import { describe, expect, it } from "vitest";

import { renderCustomerDays } from "./view.js";
import type { CustomerDaysViewModel } from "./view-model.js";

const READY: CustomerDaysViewModel = {
  phase: "ready",
  message: "",
  headings: ["Customer", "Monday", "Next Monday", "Action"],
  rows: [
    {
      customerId: "customer:2",
      displayName: "Customer <One>",
      days: [
        { day: "monday", label: "Monday", value: "1" },
        { day: "nextMonday", label: "Next Monday", value: "" },
      ],
    },
  ],
};

describe("Customer Meal Plan Days Renderer", () => {
  it("renders one semantic form table with native controls", () => {
    const html = renderCustomerDays(READY);
    expect(html).toContain("<form");
    expect(html).toContain("<caption>Customer Meal Plan Days</caption>");
    expect(html).toContain("Customer &lt;One&gt;");
    expect(html).toContain("Next Monday");
    expect(html).toContain('type="number" min="1" step="1"');
    expect(html).toContain('value=""');
  });

  it("renders loading, Empty, and escaped failure states", () => {
    expect(renderCustomerDays({ ...READY, phase: "loading" })).toContain("Loading");
    expect(renderCustomerDays({ ...READY, rows: [] })).toContain('role="status" data-empty-state');
    expect(renderCustomerDays({ ...READY, phase: "failed", message: "<Failed>" })).toContain(
      "&lt;Failed&gt;",
    );
  });
});
