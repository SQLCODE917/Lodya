import type { HealthyMealRow } from "@lodya/core";
import { describe, expect, it } from "vitest";

import {
  INITIAL_HEALTHY_MEALS_STATE,
  reduceHealthyMeals,
  renderHealthyMeals,
} from "./healthy-meals-ui.js";

const row: HealthyMealRow = {
  firstName: "First <Name>",
  lastName: "Last",
  shippingAddress: null,
  phone: "555-0100",
  orderNumber: "100",
  healthyMealsDeliveryDate: "2026-01-03",
  healthyMealsNote: "Note & detail",
  lineItemProductName: "Meal",
  lineItemQuantity: 2,
};

describe("Healthy Meals UI", () => {
  it("renders all nine Workbook columns in a read-only semantic table", () => {
    const state = reduceHealthyMeals(INITIAL_HEALTHY_MEALS_STATE, {
      type: "loaded",
      rows: [row],
    });
    const html = renderHealthyMeals(state);
    expect(html).toContain(
      "<caption>Healthy Meal Order Lines for the current planning range</caption>",
    );
    for (const heading of [
      "firstName",
      "lastName",
      "shippingAddress",
      "phone",
      "orderNumber",
      "healthyMealsDeliveryDate",
      "healthyMealsNote",
      "lineItemProductName",
      "lineItemQuantity",
    ])
      expect(html).toContain(`<th scope="col">${heading}</th>`);
    expect(html).toContain("First &lt;Name&gt;");
    expect(html).toContain("Note &amp; detail");
    expect(html).not.toContain("<form");
    expect(html).not.toContain("<button");
  });

  it("renders an Empty State plus loading and failure states", () => {
    expect(
      renderHealthyMeals(
        reduceHealthyMeals(INITIAL_HEALTHY_MEALS_STATE, { type: "loaded", rows: [] }),
      ),
    ).toContain('role="status" data-empty-state');
    expect(renderHealthyMeals(INITIAL_HEALTHY_MEALS_STATE)).toContain("Loading Healthy Meals");
    expect(
      renderHealthyMeals(reduceHealthyMeals(INITIAL_HEALTHY_MEALS_STATE, { type: "failed" })),
    ).toContain('role="alert"');
  });
});
