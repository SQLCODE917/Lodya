import { INITIAL_ORDER_LEDGER_STATE, reduceOrderLedger } from "./controller.js";
import { buildOrderSeed, type OrderSourceRow } from "@lodya/core";
import { describe, expect, it } from "vitest";

import { projectOrderLedger, projectOrderLedgerView, projectDetails } from "./view-model.js";

const ROW: OrderSourceRow = {
  sourceRow: 2,
  orderNumber: "1001",
  customerEmail: "customer@example.test",
  firstName: "Test",
  lastName: "Customer",
  billingAddress: "Billing address",
  shippingAddress: null,
  phone: "555",
  lineItemQuantity: 2,
  lineItemProductName: "Meal",
  lineItemSku: "SKU",
  freeTastingDeliveryDate: "2026-01-02",
  deliveryDayNextWeek: null,
  healthyMealsDeliveryDate: null,
  createdOn: "2026-01-01T12:00:00.000Z",
  recurringDeliveryAddress: null,
  recurringCustomerName: null,
  healthyMealsNote: "Keep cold",
  freeTastingDueDate: "1/2/2026",
};

describe("Order Ledger View Model", () => {
  it("projects every Workbook column and optional display value", () => {
    const orders = buildOrderSeed([ROW]);
    expect(projectOrderLedger(orders)).toEqual([
      expect.objectContaining({
        orderNumber: "1001",
        quantity: "2",
        sku: "SKU",
        destination: "—",
        role: "Recorded contact",
      }),
    ]);
    expect(
      projectOrderLedgerView({ orders, page: 0, phase: "ready", search: "", selected: null }).phase,
    ).toBe("ready");
  });
});

it("keeps the search and the selected Source Row after another order appears", () => {
  const orders = buildOrderSeed([
    ROW,
    { ...ROW, orderNumber: "1002", sourceRow: 3, firstName: "Another" },
  ]);
  const state = { orders, page: 0, phase: "ready", search: "test", selected: 2 } as const;
  expect(projectOrderLedgerView(state).rows.map((row) => row.line)).toEqual([2]);
  const details = projectDetails(state);
  expect(details?.title).toContain("1001");
  expect(details?.sections.flatMap((s) => s.fields)).toContainEqual(["Notes", "Keep cold"]);
  expect(projectDetails({ ...state, selected: 99 })).toBeNull();
});

it("pages by purchase, keeps a selected line in view on refresh and searches all pages", () => {
  const orders = buildOrderSeed([
    ...Array.from({ length: 50 }, (_, i) => ({
      ...ROW,
      sourceRow: i + 2,
      orderNumber: String(1000 + i),
    })),
    { ...ROW, sourceRow: 52, orderNumber: "1049" },
    { ...ROW, sourceRow: 53, orderNumber: "1050", firstName: "Last" },
  ]);
  const state = { ...INITIAL_ORDER_LEDGER_STATE, orders };
  expect(projectOrderLedgerView(state).rows.map((row) => row.line)).toEqual(
    Array.from({ length: 51 }, (_, i) => i + 2),
  );
  const last = reduceOrderLedger(state, { type: "page", step: 1 });
  expect(projectOrderLedgerView(last).rows.map((row) => row.line)).toEqual([53]);
  expect(reduceOrderLedger(last, { type: "page", step: 1 }).page).toBe(1);
  expect(reduceOrderLedger(last, { type: "search", value: "Test" }).page).toBe(0);
  expect(
    projectOrderLedgerView(reduceOrderLedger(state, { type: "search", value: "Last" })).rows.map(
      (row) => row.line,
    ),
  ).toEqual([53]);
  const refresh = reduceOrderLedger(
    { ...last, selected: 53 },
    { type: "loaded", orders: [...orders.slice(50), ...orders.slice(0, 50)] },
  );
  expect(refresh).toMatchObject({ page: 0, selected: 53 });
  expect(reduceOrderLedger(refresh, { type: "loaded", orders: [] })).toMatchObject({
    page: 0,
    selected: null,
  });
});
