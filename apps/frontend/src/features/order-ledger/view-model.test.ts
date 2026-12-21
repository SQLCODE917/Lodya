import { buildOrderSeed, type OrderSourceRow } from "@lodya/core";
import { describe, expect, it } from "vitest";

import { projectOrderFetch, projectOrderLedger, projectOrderLedgerView } from "./view-model.js";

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
        lineItemQuantity: "2",
        lineItemSku: "SKU",
        shippingAddress: "—",
        healthyMealsNote: "Keep cold",
      }),
    ]);
    expect(projectOrderLedgerView({ orders, phase: "ready" }).phase).toBe("ready");
  });
});

it("distinguishes pending, missing credentials, no changes and interrupted imports", () => {
  const state = { orders: [], phase: "ready" } as const;
  const report = { added: 0, existing: 3, pages: 1, testOrders: 1, errors: [], warnings: [] };
  expect(projectOrderFetch({ ...state, phase: "loading" })).toMatchObject({
    retry: false,
    pending: false,
  });
  expect(projectOrderFetch({ ...state, intake: "pending" })).toMatchObject({
    retry: false,
    pending: true,
  });
  const project = (result: (typeof report & { failure?: string }) | null) =>
    projectOrderFetch({
      ...state,
      phase: result === null ? "failed" : "ready",
      intake: { report: result },
    });
  expect(project(report).message).toBe(
    "Squarespace · No new orders · 3 already saved · 1 test order skipped",
  );
  expect(project({ ...report, failure: "SQUARESPACE_API_KEY required" }).message).toContain(
    "restart Lodya",
  );
  expect(project({ ...report, added: 2, failure: "page 2" }).message).toContain("2 orders added");
  expect(project(null).message).toContain("Could not refresh");
  for (const result of [report, { ...report, failure: "page 2" }, null]) {
    expect(project(result)).toMatchObject({ retry: result !== report, pending: false });
  }
});
