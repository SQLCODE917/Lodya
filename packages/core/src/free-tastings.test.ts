import { describe, expect, it } from "vitest";

import type { EditableSettings, PlanningFiltersPort } from "./editable-settings.js";
import { FREE_TASTINGS_CONTRACT, deriveFreeTastings, isFreeTastingRow } from "./free-tastings.js";
import { ConfigurationRequiredError } from "./editable-settings.js";
import { workbookOrder } from "./order-review.js";
import type { OrderSnapshot as Order, OrderLine } from "./order.js";
import type { OrderReportPort } from "./order-ledger.js";

const settings: EditableSettings = {
  freeTastingSkus: ["ACTIVE", "INACTIVE"],
  oneDayTastingSkus: ["ONE"],
  healthyMealSkus: ["HEALTHY"],
  planningDateFrom: "2026-01-02",
  planningDateTo: "2026-01-04",
};

const line = (values: Partial<OrderLine> = {}): OrderLine => ({
  sourceRow: 2,
  quantity: 1,
  productName: "Tasting",
  sku: "ACTIVE",
  freeTastingDeliveryDate: "2026-01-02",
  deliveryDayNextWeek: null,
  healthyMealsDeliveryDate: null,
  recurringDeliveryAddress: null,
  recurringCustomerName: null,
  healthyMealsNote: null,
  freeTastingDueDate: null,
  ...values,
});

const order = (values: Partial<Order> = {}): Order => ({
  orderNumber: "100",
  firstSourceRow: 2,
  customerEmail: "customer@example.test",
  firstName: "First",
  lastName: "Customer",
  billingAddress: "Billing",
  shippingAddress: null,
  phone: "555-0100",
  createdOn: "2025-12-01T00:00:00.000Z",
  lines: [line()],
  ...values,
});

function ports(
  orders: readonly Order[],
  values: EditableSettings | null = settings,
): readonly [OrderReportPort, PlanningFiltersPort] {
  return [
    { hasOrders: () => orders.length > 0, candidates: () => orders.map(workbookOrder) },
    { load: () => values },
  ];
}

describe("Free Tastings", () => {
  it("selects only the Active Free Tasting SKU on both delivery-date boundaries", async () => {
    const [orders, filters] = ports([
      order({
        lines: [
          line({ sourceRow: 2, productName: "From", freeTastingDeliveryDate: "2026-01-02" }),
          line({ sourceRow: 3, productName: "To", freeTastingDeliveryDate: "2026-01-04" }),
          line({ sourceRow: 4, productName: "Other configured", sku: "INACTIVE" }),
          line({ sourceRow: 5, productName: "Missing date", freeTastingDeliveryDate: null }),
          line({ sourceRow: 6, productName: "Outside", freeTastingDeliveryDate: "2026-01-05" }),
        ],
      }),
    ]);

    expect(
      (await deriveFreeTastings(orders, filters)).map(
        ({ lineItemProductName }) => lineItemProductName,
      ),
    ).toEqual(["From", "To"]);
  });

  it("projects exact fields and orders by delivery date then Source Row", async () => {
    const [orders, filters] = ports([
      order({
        firstName: "Projected",
        lastName: "Name",
        phone: "555-0199",
        lines: [
          line({ sourceRow: 5, productName: "Later Tie", freeTastingDeliveryDate: "2026-01-03" }),
          line({
            sourceRow: 2,
            productName: "Earlier",
            freeTastingDeliveryDate: "2026-01-02",
            recurringDeliveryAddress: "Recurring",
            quantity: 4,
            freeTastingDueDate: "Due",
          }),
          line({ sourceRow: 4, productName: "Early Tie", freeTastingDeliveryDate: "2026-01-03" }),
        ],
      }),
    ]);

    const rows = await deriveFreeTastings(orders, filters);
    expect(rows.map(({ lineItemProductName }) => lineItemProductName)).toEqual([
      "Earlier",
      "Early Tie",
      "Later Tie",
    ]);
    expect(rows[0]).toEqual({
      sourceRow: 2,
      contactRole: "recorded",
      reviewFields: [],
      destination: { source: "line", address: "Recurring" },
      firstName: "Projected",
      lastName: "Name",
      recurringDeliveryAddress: "Recurring",
      phone: "555-0199",
      orderNumber: "100",
      freeTastingDeliveryDate: "2026-01-02",
      lineItemQuantity: 4,
      lineItemProductName: "Earlier",
      freeTastingDueDate: "Due",
    });
  });

  it("returns an empty list without an Active Free Tasting SKU", async () => {
    const [orders, filters] = ports([order()], { ...settings, freeTastingSkus: [] });
    expect(await deriveFreeTastings(orders, filters)).toEqual([]);
  });

  it("returns an empty list without loading settings when Orders are empty", async () => {
    let settingsLoaded = false;
    await expect(
      deriveFreeTastings(
        {
          hasOrders: () => false,
          candidates: () => {
            throw Error("No orders");
          },
        },
        {
          load: () => {
            settingsLoaded = true;
            return null;
          },
        },
      ),
    ).resolves.toEqual([]);
    expect(settingsLoaded).toBe(false);
  });

  it("requires settings when Orders exist", async () => {
    await expect(
      deriveFreeTastings(
        { hasOrders: () => true, candidates: () => [workbookOrder(order())] },
        { load: () => null },
      ),
    ).rejects.toThrowError(ConfigurationRequiredError);
  });
});

describe("Free Tastings contract", () => {
  it("round trips ordered rows", async () => {
    const [orders, filters] = ports([order()]);
    const rows = await deriveFreeTastings(orders, filters);
    expect(
      FREE_TASTINGS_CONTRACT.parseRequest(FREE_TASTINGS_CONTRACT.encodeRequest(undefined)),
    ).toEqual({
      ok: true,
      value: undefined,
    });
    expect(
      FREE_TASTINGS_CONTRACT.parseResponse(FREE_TASTINGS_CONTRACT.encodeResponse(rows)),
    ).toEqual({
      ok: true,
      value: rows,
    });
    expect(isFreeTastingRow(rows[0])).toBe(true);
  });

  it("rejects malformed syntax, fields, and primitive values", () => {
    const request = FREE_TASTINGS_CONTRACT.encodeRequest(undefined);
    for (const invalid of [
      { ...request, path: "/wrong" },
      { ...request, method: "POST" },
      { ...request, body: "x" },
    ])
      expect(FREE_TASTINGS_CONTRACT.parseRequest(invalid)).toMatchObject({ ok: false });
    const response = { status: 200, headers: { "content-type": "application/json" }, body: "[]" };
    for (const invalid of [
      { ...response, status: 500 },
      { ...response, headers: {} },
      { ...response, body: "{" },
      { ...response, body: "{}" },
      { ...response, body: JSON.stringify([{ firstName: "Extra", extra: true }]) },
    ])
      expect(FREE_TASTINGS_CONTRACT.parseResponse(invalid)).toMatchObject({ ok: false });
  });
});
