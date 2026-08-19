import { describe, expect, it } from "vitest";

import type { Customer, Recipe } from "./index.js";
import { validateCustomer, validateRecipe } from "./index.js";
import { evaluateRecipeEligibility } from "./recipe-eligibility.js";

const CUSTOMER = customer();

function recipe(id: string, tags: readonly string[]): Recipe {
  const result = validateRecipe({
    id,
    name: id,
    mealTypes: ["LUNCH"],
    customerConstraintTags: tags,
    withinMealTags: [],
    betweenDayTags: [],
  });
  if (result.kind === "invalid") throw new Error("test Recipe is invalid");
  return result.recipe;
}

function customer(): Customer {
  const result = validateCustomer({
    id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    displayName: "Ada",
    constraints: [{ constraintTag: "NO_PORK" }, { constraintTag: "NO_LACTOSE" }],
  });
  if (result.kind === "invalid") throw new Error("test Customer is invalid");
  return result.customer;
}

describe("Recipe eligibility", () => {
  it("keeps eligible Recipes and exclusions in original Recipe order", () => {
    const first = recipe("11111111-1111-4111-8111-111111111111", ["NO_PORK"]);
    const eligible = recipe("22222222-2222-4222-8222-222222222222", ["VEGAN"]);
    const last = recipe("33333333-3333-4333-8333-333333333333", ["NO_LACTOSE"]);

    expect(evaluateRecipeEligibility(CUSTOMER, [first, eligible, last])).toEqual({
      eligibleRecipes: [eligible],
      exclusions: [
        { recipe: first, excludedConstraintTag: "NO_PORK" },
        { recipe: last, excludedConstraintTag: "NO_LACTOSE" },
      ],
    });
  });

  it("reports the first matching tag in Recipe order", () => {
    const candidate = recipe("11111111-1111-4111-8111-111111111111", ["NO_LACTOSE", "NO_PORK"]);
    expect(evaluateRecipeEligibility(CUSTOMER, [candidate]).exclusions).toEqual([
      { recipe: candidate, excludedConstraintTag: "NO_LACTOSE" },
    ]);
  });

  it("matches exactly and case-sensitively and freezes result collections", () => {
    const canonical = recipe("11111111-1111-4111-8111-111111111111", ["NO_PORK"]);
    const lowercase = { ...canonical, customerConstraintTags: ["no_pork"] } as unknown as Recipe;
    const result = evaluateRecipeEligibility(CUSTOMER, [lowercase]);
    expect(result).toEqual({ eligibleRecipes: [lowercase], exclusions: [] });
    expect(Object.isFrozen(result)).toBe(true);
    expect(Object.isFrozen(result.eligibleRecipes)).toBe(true);
    expect(Object.isFrozen(result.exclusions)).toBe(true);
  });

  it("accepts empty Customers and Recipe collections", () => {
    const noConstraints = { ...CUSTOMER, constraints: [] };
    const candidate = recipe("11111111-1111-4111-8111-111111111111", ["NO_PORK"]);
    expect(evaluateRecipeEligibility(noConstraints, [candidate]).eligibleRecipes).toEqual([
      candidate,
    ]);
    expect(evaluateRecipeEligibility(CUSTOMER, [])).toEqual({
      eligibleRecipes: [],
      exclusions: [],
    });
  });
});
