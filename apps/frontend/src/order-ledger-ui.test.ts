import { buildOrderSeed, type OrderSourceRow } from "@lodya/core";
import { describe, expect, it } from "vitest";

import { projectOrderLedger, renderOrderLedger } from "./order-ledger-ui.js";

const ROW: OrderSourceRow = {
  sourceRow: 2,
  orderNumber: "1001",
  customerEmail: "customer@example.test",
  firstName: "Test",
  lastName: "Customer",
  billingAddress: "Billing <address>",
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

describe("Order Ledger UI", () => {
  it("projects every Workbook column and optional display value", () => {
    expect(projectOrderLedger(buildOrderSeed([ROW]))).toEqual([
      expect.objectContaining({
        orderNumber: "1001",
        lineItemQuantity: "2",
        lineItemSku: "SKU",
        shippingAddress: "—",
        healthyMealsNote: "Keep cold",
      }),
    ]);
  });

  it("renders a read-only semantic table with escaped values", () => {
    const html = renderOrderLedger({ orders: buildOrderSeed([ROW]), phase: "ready" });
    expect(html).toContain(
      "<caption>Imported Orders and Order Lines in Workbook source order</caption>",
    );
    expect(html).toContain("Billing &lt;address&gt;");
    expect(html).not.toContain("<form");
    expect(html).not.toContain("<button");
    expect(renderOrderLedger({ orders: [], phase: "loading" })).toContain("Loading Orders");
    expect(renderOrderLedger({ orders: [], phase: "failed" })).toContain('role="alert"');
  });
});
