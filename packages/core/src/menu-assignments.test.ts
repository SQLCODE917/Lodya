import { describe, expect, it } from "vitest";

import { buildCustomerSeed, type CustomerDays } from "./customer-days.js";
import {
  MenuPositionSeedValidationError,
  buildMenuPositionSeed,
  type MenuPositionSourceRow,
} from "./menu-assignments.js";
import { buildRecipeSeed, type RecipeSeedSourceRow } from "./recipe-seed.js";

const blankDays: CustomerDays = {
  monday: null,
  tuesday: null,
  wednesday: null,
  thursday: null,
  friday: null,
  saturday: null,
  sunday: null,
  nextMonday: null,
};
const blankDishes: MenuPositionSourceRow["dishes"] = {
  monday: null,
  tuesday: null,
  wednesday: null,
  thursday: null,
  friday: null,
  saturday: null,
  sunday: null,
  nextMonday: null,
};
const customer = (sourceRow: number, displayName = "Customer") => ({
  sourceRow,
  displayName,
  days: blankDays,
});
const recipeRow = (sourceRow: number, chineseDishName: string): RecipeSeedSourceRow => ({
  sourceRow,
  chineseDishName,
  rawIngredient: null,
  rawAmount: null,
  cookedIngredient: null,
  cookedAmount: null,
  chineseNote: null,
  englishDishName: "Recipe",
  englishRawIngredient: null,
  englishAmount: null,
  englishNote: null,
});
const menuRow = (
  sourceRow: number,
  values: Partial<MenuPositionSourceRow> = {},
): MenuPositionSourceRow => ({
  sourceRow,
  customerDisplayName: "Customer",
  displayGroup: 1,
  dishes: { ...blankDishes, monday: "Known", friday: "Missing" },
  ...values,
});

function fixtures() {
  return {
    customers: buildCustomerSeed([customer(2)]),
    recipes: buildRecipeSeed([recipeRow(2, "Known")]).seed.recipes,
  };
}

describe("Menu Position seed", () => {
  it("creates ordered positions, exact Recipe links, empty cells, and warnings", () => {
    const { customers, recipes } = fixtures();
    const result = buildMenuPositionSeed([menuRow(3), menuRow(2)], customers, recipes);
    expect(
      result.menuPositions.map(({ menuPositionId, position }) => ({ menuPositionId, position })),
    ).toEqual([
      { menuPositionId: "menu-position:2", position: 1 },
      { menuPositionId: "menu-position:3", position: 2 },
    ]);
    expect(result.menuPositions[0]?.assignments).toMatchObject({
      monday: { dishName: "Known", recipeSourceKey: "zh:Known" },
      tuesday: null,
      friday: { dishName: "Missing", recipeSourceKey: null },
    });
    expect(result.diagnostics).toHaveLength(2);
    expect(result.diagnostics[0]).toMatchObject({
      severity: "warning",
      code: "MISSING_RECIPE",
      cell: "F2",
    });
  });

  it.each([
    [[menuRow(1)], [customer(2)], "SOURCE_ROW_INVALID"],
    [[menuRow(2), menuRow(2)], [customer(2)], "DUPLICATE_SOURCE_ROW"],
    [[menuRow(2, { displayGroup: 0 })], [customer(2)], "DISPLAY_GROUP_INVALID"],
    [[menuRow(2, { customerDisplayName: "Absent" })], [customer(2)], "MISSING_CUSTOMER"],
    [[menuRow(2)], [customer(2), customer(3)], "AMBIGUOUS_CUSTOMER"],
    [[menuRow(2, { dishes: { ...blankDishes, monday: " " } })], [customer(2)], "DISH_NAME_INVALID"],
  ] as const)("rejects invalid source relationships %#", (rows, customerRows, code) => {
    const recipes = fixtures().recipes;
    expect(() =>
      buildMenuPositionSeed(rows, buildCustomerSeed(customerRows), recipes),
    ).toThrowError(MenuPositionSeedValidationError);
    try {
      buildMenuPositionSeed(rows, buildCustomerSeed(customerRows), recipes);
    } catch (error) {
      expect(
        (error as MenuPositionSeedValidationError).diagnostics.some(
          (diagnostic) => diagnostic.code === code,
        ),
      ).toBe(true);
    }
  });
});
