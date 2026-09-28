import { buildOrderSeed, type OrderSourceRow } from "@lodya/core";
import { describe, expect, it } from "vitest";

import { projectOrderLedger, projectOrderLedgerView } from "./view-model.js";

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
