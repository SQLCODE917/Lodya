import { expect, it } from "vitest";
import { renderOrderLedger, renderDetails } from "./view.js";
it("identifies the exact line in a read-only row and escapes all private answers", () => {
  const html = renderOrderLedger({
    phase: "ready",
    filtered: false,
    rows: [
      {
        orderNumber: "1001",
        name: "Name",
        phone: "—",
        role: "Recipient",
        source: "Shipping address",
        destination: "Billing <address>",
        line: 2,
        sku: "A",
        product: "Meal",
        quantity: "2",
        day: null,
        date: null,
        tasting: null,
        review: "Review weekday",
      },
    ],
  });
  expect(html).toContain("<caption>Orders and Order Lines in ledger order</caption>");
  expect(html).toContain("Billing &lt;address&gt;");
  expect(html).toContain("Details for order 1001, line 2");
  expect(html).not.toContain("<form");
  expect(
    renderDetails({
      phase: "ready",
      title: "Order",
      product: "Meals",
      issue: null,
      review: [{ title: "Review", fields: [["Line", "<script>"]] }],
      sections: [],
    }),
  ).toContain("&lt;script&gt;");
});
it("renders loading, empty, filtered and failure states", () => {
  const empty = { filtered: false, rows: [] };
  expect(renderOrderLedger({ ...empty, phase: "loading" })).toContain("Loading Orders");
  expect(renderOrderLedger({ ...empty, phase: "ready" })).toContain("data-empty-state");
  expect(renderOrderLedger({ ...empty, filtered: true, phase: "ready" })).toContain(
    "No orders match",
  );
  expect(renderOrderLedger({ ...empty, phase: "failed" })).toContain('role="alert"');
});
