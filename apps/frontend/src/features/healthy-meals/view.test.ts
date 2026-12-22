import { describe, expect, it } from "vitest";

import { renderHealthyMeals } from "./view.js";
import type { HealthyMealsViewModel } from "./view-model.js";

const READY: HealthyMealsViewModel = {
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
      shippingAddress: "",
      phone: "555-0100",
      orderNumber: "100",
      healthyMealsDeliveryDate: "2026-01-03",
      healthyMealsNote: "Note & detail",
      lineItemProductName: "Meal",
      lineItemQuantity: "2",
    },
  ],
};

describe("Healthy Meals Renderer", () => {
  it("renders all Workbook columns in a read-only semantic table", () => {
    const html = renderHealthyMeals(READY);
    expect(html).toContain(
      "<caption>Healthy Meal Order Lines for the current planning range</caption>",
    );
    expect(html).toContain("First &lt;Name&gt;");
    expect(html).toContain("Note &amp; detail");
    expect(html).toContain("Review weekday");
    expect(html).toContain("Recipient");
    expect(html).toContain("South");
    expect(html).toContain("Line address");
    expect(html).not.toContain("<form");
    expect(html).not.toContain("<button");
  });

  it("renders loading, Empty, and failure states", () => {
    expect(renderHealthyMeals({ phase: "loading", rows: [] })).toContain("Loading Healthy Meals");
    expect(renderHealthyMeals({ phase: "ready", rows: [] })).toContain(
      'role="status" data-empty-state',
    );
    expect(renderHealthyMeals({ phase: "failed", rows: [] })).toContain('role="alert"');
  });
});
