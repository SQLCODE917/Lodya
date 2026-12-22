import { INITIAL_ORDER_LEDGER_STATE, reduceOrderLedger } from "./controller.js";
import { buildOrderSeed, workbookOrder, type OrderSourceRow } from "@lodya/core";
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
    const orders = buildOrderSeed([ROW]).map(workbookOrder);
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
      projectOrderLedgerView({
        orders,
        total: 1,
        page: 0,
        phase: "ready",
        search: "",
        selected: null,
      }).phase,
    ).toBe("ready");
  });
});

it("keeps the search and the selected Source Row after another order appears", () => {
  const orders = buildOrderSeed([ROW]).map(workbookOrder);
  const state = { orders, total: 1, page: 0, phase: "ready", search: "test", selected: 2 } as const;
  expect(projectOrderLedgerView(state).rows.map((row) => row.line)).toEqual([2]);
  const details = projectDetails(state);
  expect(details?.title).toContain("1001");
  expect(details?.sections.flatMap((s) => s.fields)).toContainEqual(["Notes", "Keep cold"]);
  expect(projectDetails({ ...state, selected: 99 })).toBeNull();
});

it("shows the returned page once, preserves an open line, and clears unrelated rows on search", () => {
  const orders = buildOrderSeed([ROW]).map(workbookOrder);
  const last = reduceOrderLedger(INITIAL_ORDER_LEDGER_STATE, {
    type: "loaded",
    result: { orders, total: 51, page: 1 },
  });
  expect(projectOrderLedgerView(last)).toMatchObject({
    range: "Orders 51–51 of 51",
    previous: true,
    next: false,
    rows: [{ line: 2 }],
  });
  expect(reduceOrderLedger(last, { type: "page", step: 1 })).toBe(last);
  expect(reduceOrderLedger(last, { type: "page", step: -1 })).toMatchObject({
    page: 0,
    phase: "loading",
  });
  expect(reduceOrderLedger(last, { type: "search", value: "Other" })).toMatchObject({
    page: 0,
    orders: [],
    phase: "loading",
  });
  const moved = reduceOrderLedger(
    { ...last, selected: 2 },
    { type: "loaded", result: { orders, total: 1, page: 0 } },
  );
  expect(moved).toMatchObject({ page: 0, selected: 2 });
  expect(
    reduceOrderLedger(moved, { type: "loaded", result: { orders: [], total: 0, page: 0 } })
      .selected,
  ).toBeNull();
});
