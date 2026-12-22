import { describe, expect, it } from "vitest";

import type { EditableSettings, PlanningFiltersPort } from "./editable-settings.js";
import { HEALTHY_MEALS_CONTRACT, deriveHealthyMeals, isHealthyMealRow } from "./healthy-meals.js";

import { workbookOrder } from "./order-review.js";
import type { OrderSnapshot as Order, OrderLine } from "./order.js";
import type { OrderReportPort } from "./order-ledger.js";

const settings: EditableSettings = {
  freeTastingSkus: ["FREE"],
  oneDayTastingSkus: ["ONE"],
  healthyMealSkus: ["HEALTHY-A", "HEALTHY-B"],
  planningDateFrom: "2026-01-02",
  planningDateTo: "2026-01-04",
};

const line = (values: Partial<OrderLine> = {}): OrderLine => ({
  sourceRow: 2,
  quantity: 1,
  productName: "Meal",
  sku: "HEALTHY-A",
  freeTastingDeliveryDate: null,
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
  createdOn: "2026-01-02T23:59:00.000Z",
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

describe("Healthy Meals", () => {
  it("selects exact SKUs on both inclusive Created On boundary dates", async () => {
    const [orders, filters] = ports([
      order({
        orderNumber: "from",
        createdOn: "2026-01-02T23:59:00.000Z",
        lines: [line({ sourceRow: 2, sku: "HEALTHY-A" })],
      }),
      order({
        orderNumber: "to",
        createdOn: "2026-01-04T23:59:00.000Z",
        lines: [line({ sourceRow: 3, sku: "HEALTHY-B" })],
      }),
      order({
        orderNumber: "case",
        createdOn: "2026-01-03T00:00:00.000Z",
        lines: [line({ sourceRow: 4, sku: "healthy-a" })],
      }),
      order({
        orderNumber: "outside",
        createdOn: "2026-01-05T00:00:00.000Z",
        lines: [line({ sourceRow: 5 })],
      }),
    ]);

    const rows = await deriveHealthyMeals(orders, filters);
    if ("state" in rows) throw new Error("Expected rows");
    expect(rows.map(({ orderNumber }) => orderNumber)).toEqual(["from", "to"]);
  });

  it("projects exact fields and orders null then ascending delivery dates with Source Row ties", async () => {
    const [orders, filters] = ports([
      order({
        firstName: "Projected",
        lastName: "Name",
        shippingAddress: "Ship",
        phone: "555-0199",
        lines: [
          line({ sourceRow: 5, productName: "Later Tie", healthyMealsDeliveryDate: "2026-01-03" }),
          line({ sourceRow: 2, productName: "Blank", healthyMealsNote: "Note", quantity: 4 }),
          line({ sourceRow: 4, productName: "Early Tie", healthyMealsDeliveryDate: "2026-01-03" }),
          line({ sourceRow: 3, productName: "Earlier", healthyMealsDeliveryDate: "2026-01-02" }),
        ],
      }),
    ]);

    const rows = await deriveHealthyMeals(orders, filters);
    if ("state" in rows) throw new Error("Expected rows");
    expect(rows.map(({ lineItemProductName }) => lineItemProductName)).toEqual([
      "Blank",
      "Earlier",
      "Early Tie",
      "Later Tie",
    ]);
    expect(rows[0]).toEqual({
      sourceRow: 2,
      contactRole: "recorded",
      reviewFields: [],
      destination: { source: "shipping", address: "Ship" },
      firstName: "Projected",
      lastName: "Name",
      shippingAddress: "Ship",
      phone: "555-0199",
      orderNumber: "100",
      healthyMealsDeliveryDate: null,
      healthyMealsNote: "Note",
      lineItemProductName: "Blank",
      lineItemQuantity: 4,
    });
  });

  it("returns an empty list when no Order Line matches", async () => {
    const [orders, filters] = ports([order({ lines: [line({ sku: "OTHER" })] })]);
    expect(await deriveHealthyMeals(orders, filters)).toEqual([]);
  });

  it("returns an empty list without loading settings when Orders are empty", async () => {
    let settingsLoaded = false;
    await expect(
      deriveHealthyMeals(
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
    const result = await deriveHealthyMeals(...ports([order()], null));
    expect(result).toEqual({ state: "catalog-required" });
    expect(
      HEALTHY_MEALS_CONTRACT.parseResponse(HEALTHY_MEALS_CONTRACT.encodeResponse(result)),
    ).toEqual({ ok: true, value: result });
  });
});

describe("Healthy Meals contract", () => {
  it("round trips ordered rows", async () => {
    const [orders, filters] = ports([order()]);
    const rows = await deriveHealthyMeals(orders, filters);
    if ("state" in rows) throw new Error("Expected rows");
    expect(
      HEALTHY_MEALS_CONTRACT.parseRequest(HEALTHY_MEALS_CONTRACT.encodeRequest(undefined)),
    ).toEqual({
      ok: true,
      value: undefined,
    });
    expect(
      HEALTHY_MEALS_CONTRACT.parseResponse(HEALTHY_MEALS_CONTRACT.encodeResponse(rows)),
    ).toEqual({
      ok: true,
      value: rows,
    });
    expect(isHealthyMealRow(rows[0])).toBe(true);
  });

  it("rejects malformed syntax, fields, and primitive values", () => {
    const request = HEALTHY_MEALS_CONTRACT.encodeRequest(undefined);
    for (const invalid of [
      { ...request, path: "/wrong" },
      { ...request, method: "POST" },
      { ...request, body: "x" },
    ])
      expect(HEALTHY_MEALS_CONTRACT.parseRequest(invalid)).toMatchObject({ ok: false });
    const response = { status: 200, headers: { "content-type": "application/json" }, body: "[]" };
    for (const invalid of [
      { ...response, status: 500 },
      { ...response, headers: {} },
      { ...response, body: "{" },
      { ...response, body: "{}" },
      { ...response, body: JSON.stringify([{ firstName: "Extra", extra: true }]) },
    ])
      expect(HEALTHY_MEALS_CONTRACT.parseResponse(invalid)).toMatchObject({ ok: false });
  });
});

it("keeps an unresolved Workbook phone without assigning it to a named person", async () => {
  const rows = await deriveHealthyMeals(...ports([order({ firstName: "", lastName: "" })]));
  if ("state" in rows) throw Error("Expected rows");
  expect(isHealthyMealRow(rows[0])).toBe(true);
  expect(rows[0]).toMatchObject({
    contactRole: "recorded",
    firstName: "",
    lastName: "",
    phone: "555-0100",
  });
});
