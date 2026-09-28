import { describe, expect, it } from "vitest";

import { renderOrderLedger } from "./view.js";
import type { OrderLedgerViewModel } from "./view-model.js";

const READY: OrderLedgerViewModel = {
  phase: "ready",
  rows: [
    {
      orderNumber: "1001",
      customerEmail: "customer@example.test",
      firstName: "Test",
      lastName: "Customer",
      billingAddress: "Billing <address>",
      shippingAddress: "—",
      phone: "555",
      lineItemQuantity: "2",
      lineItemProductName: "Meal",
      lineItemSku: "SKU",
      freeTastingDeliveryDate: "2026-01-02",
      deliveryDayNextWeek: "—",
      healthyMealsDeliveryDate: "—",
      createdOn: "2026-01-01T12:00:00.000Z",
      recurringDeliveryAddress: "—",
      recurringCustomerName: "—",
      healthyMealsNote: "Keep cold",
      freeTastingDueDate: "1/2/2026",
    },
  ],
};

describe("Order Ledger Renderer", () => {
  it("renders a read-only semantic table with escaped values", () => {
    const html = renderOrderLedger(READY);
    expect(html).toContain(
      "<caption>Imported Orders and Order Lines in Workbook source order</caption>",
    );
    expect(html).toContain("Billing &lt;address&gt;");
    expect(html).not.toContain("<form");
    expect(html).not.toContain("<button");
  });

  it("renders loading, Empty, and failure states", () => {
    expect(renderOrderLedger({ phase: "loading", rows: [] })).toContain("Loading Orders");
    expect(renderOrderLedger({ phase: "ready", rows: [] })).toContain(
      'role="status" data-empty-state',
    );
    expect(renderOrderLedger({ phase: "failed", rows: [] })).toContain('role="alert"');
  });
});
