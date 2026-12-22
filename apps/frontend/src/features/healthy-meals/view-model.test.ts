import type { HealthyMealRow } from "@lodya/core";
import { describe, expect, it } from "vitest";

import { projectHealthyMeals } from "./view-model.js";

const ROW: HealthyMealRow = {
  sourceRow: 2,
  contactRole: "recorded",
  reviewFields: [],
  destination: { source: "missing", address: null },
  firstName: "First",
  lastName: "Last",
  shippingAddress: null,
  phone: "555-0100",
  orderNumber: "100",
  healthyMealsDeliveryDate: "2026-01-03",
  healthyMealsNote: null,
  lineItemProductName: "Meal",
  lineItemQuantity: 2,
};

describe("Healthy Meals View Model", () => {
  it("projects optional and numeric values into display strings", () => {
    expect(projectHealthyMeals({ phase: "ready", rows: [ROW] })).toEqual({
      phase: "ready",
      rows: [
        expect.objectContaining({
          shippingAddress: "",
          healthyMealsNote: "",
          lineItemQuantity: "2",
        }),
      ],
    });
  });
});
