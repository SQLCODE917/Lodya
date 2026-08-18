import { describe, expect, it } from "vitest";

import { type RecipeCandidate, validateRecipe } from "./recipe.js";

const VALID_ID = "11111111-1111-4111-8111-111111111111";

function candidate(overrides: Partial<RecipeCandidate> = {}): RecipeCandidate {
  return {
    id: VALID_ID,
    name: "Apple Bowl",
    mealTypes: ["BREAKFAST"],
    customerConstraintTags: [],
    withinMealTags: [],
    betweenDayTags: [],
    ...overrides,
  };
}

describe("Recipe validation", () => {
  it.each([
    ["empty identifier", { id: "" }, "/id", "required"],
    ["non-UUID identifier", { id: "recipe-1" }, "/id", "invalid_recipe_id"],
    ["uppercase UUID", { id: "AAAAAAAA-AAAA-4AAA-8AAA-AAAAAAAAAAAA" }, "/id", "invalid_recipe_id"],
    ["empty name", { name: "" }, "/name", "required"],
    ["whitespace name", { name: "  " }, "/name", "required"],
    ["padded name", { name: " Apple Bowl " }, "/name", "invalid_name"],
  ])("rejects an %s", (_label, overrides, path, code) => {
    const result = validateRecipe(candidate(overrides));
    expect(result).toEqual({
      kind: "invalid",
      issues: [expect.objectContaining({ path, code })],
    });
  });

  it("rejects a missing, unknown, and duplicate Meal Type", () => {
    expect(validateRecipe(candidate({ mealTypes: [] }))).toEqual({
      kind: "invalid",
      issues: [
        {
          path: "/meal_types",
          code: "required",
          message: "Select at least one Meal Type.",
        },
      ],
    });
    expect(validateRecipe(candidate({ mealTypes: ["BRUNCH", "BREAKFAST", "BREAKFAST"] }))).toEqual({
      kind: "invalid",
      issues: [
        {
          path: "/meal_types/0",
          code: "invalid_meal_type",
          message: '"BRUNCH" is not a Meal Type.',
        },
        {
          path: "/meal_types/2",
          code: "duplicate",
          message: "Meal Types must be unique.",
        },
      ],
    });
  });

  it.each([
    ["customerConstraintTags", "/customer_constraint_tags"],
    ["withinMealTags", "/within_meal_tags"],
    ["betweenDayTags", "/between_day_tags"],
  ] as const)("rejects empty, malformed, and duplicate %s", (field, path) => {
    const result = validateRecipe(candidate({ [field]: ["", "lowercase", "NO_PORK", "NO_PORK"] }));
    expect(result).toEqual({
      kind: "invalid",
      issues: [
        expect.objectContaining({ path: `${path}/0`, code: "invalid_constraint_tag" }),
        expect.objectContaining({ path: `${path}/1`, code: "invalid_constraint_tag" }),
        expect.objectContaining({ path: `${path}/3`, code: "duplicate" }),
      ],
    });
  });

  it("preserves every collection and its order in an immutable Recipe", () => {
    const result = validateRecipe(
      candidate({
        mealTypes: ["DINNER", "LUNCH"],
        customerConstraintTags: ["NO_PORK", "NO_LACTOSE"],
        withinMealTags: ["BEEF", "COLD"],
        betweenDayTags: ["NR2", "NR1"],
      }),
    );
    expect(result.kind).toBe("valid");
    if (result.kind !== "valid") return;
    expect(result.recipe).toEqual({
      id: VALID_ID,
      name: "Apple Bowl",
      mealTypes: ["DINNER", "LUNCH"],
      customerConstraintTags: ["NO_PORK", "NO_LACTOSE"],
      withinMealTags: ["BEEF", "COLD"],
      betweenDayTags: ["NR2", "NR1"],
    });
    expect(Object.isFrozen(result.recipe)).toBe(true);
    expect(Object.isFrozen(result.recipe.mealTypes)).toBe(true);
  });

  it("returns issues in identifier, name, Meal Type, and tag collection order", () => {
    const result = validateRecipe({
      id: "",
      name: "",
      mealTypes: [],
      customerConstraintTags: [""],
      withinMealTags: [""],
      betweenDayTags: [""],
    });
    expect(result.kind).toBe("invalid");
    if (result.kind !== "invalid") return;
    expect(result.issues.map(({ path }) => path)).toEqual([
      "/id",
      "/name",
      "/meal_types",
      "/customer_constraint_tags/0",
      "/within_meal_tags/0",
      "/between_day_tags/0",
    ]);
  });
});
