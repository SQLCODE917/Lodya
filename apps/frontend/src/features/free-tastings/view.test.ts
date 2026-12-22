import { describe, expect, it } from "vitest";

import { renderFreeTastings } from "./view.js";
import type { FreeTastingsViewModel } from "./view-model.js";

const READY: FreeTastingsViewModel = {
  phase: "ready",
  rows: [
    {
      line: "2",
      role: "Recipient",
      destination: "South",
      source: "Line address",
      review: "Review weekday",
      firstName: "First <Name>",
      lastName: "Last",
      recurringDeliveryAddress: "",
      phone: "555-0100",
      orderNumber: "100",
      freeTastingDeliveryDate: "2026-01-03",
      lineItemQuantity: "2",
      lineItemProductName: "Tasting & Meal",
      freeTastingDueDate: "Due",
    },
  ],
};

describe("Free Tastings Renderer", () => {
  it("renders all Workbook columns in a read-only semantic table", () => {
    const html = renderFreeTastings(READY);
    expect(html).toContain(
      "<caption>Free Tasting Order Lines for the current planning range</caption>",
    );
    expect(html).toContain("First &lt;Name&gt;");
    expect(html).toContain("Tasting &amp; Meal");
    expect(html).toContain("Review weekday");
    expect(html).toContain("Recipient");
    expect(html).toContain("South");
    expect(html).toContain("Line address");
    expect(html).not.toContain("<form");
    expect(html).not.toContain("<button");
  });

  it("renders loading, Empty, and failure states", () => {
    expect(renderFreeTastings({ phase: "loading", rows: [] })).toContain("Loading Free Tastings");
    expect(renderFreeTastings({ phase: "ready", rows: [] })).toContain(
      'role="status" data-empty-state',
    );
    expect(renderFreeTastings({ phase: "failed", rows: [] })).toContain('role="alert"');
  });
});
