import {
  buildCustomerSeed,
  buildMenuPositionSeed,
  buildRecipeSeed,
  deriveCustomerMenus,
  type CustomerDays,
  type MenuPositionSourceRow,
  type RecipeSeedSourceRow,
} from "@lodya/core";
import { describe, expect, it } from "vitest";

import { projectCustomerMenus } from "./view-model.js";

const DAYS: CustomerDays = {
  monday: 1,
  tuesday: null,
  wednesday: null,
  thursday: null,
  friday: null,
  saturday: null,
  sunday: null,
  nextMonday: null,
};
const DISHES: MenuPositionSourceRow["dishes"] = {
  monday: "Known",
  tuesday: "Missing <Dish>",
  wednesday: null,
  thursday: null,
  friday: null,
  saturday: null,
  sunday: null,
  nextMonday: null,
};
const RECIPE: RecipeSeedSourceRow = {
  sourceRow: 2,
  chineseDishName: "Known",
  rawIngredient: null,
  rawAmount: null,
  cookedIngredient: null,
  cookedAmount: null,
  chineseNote: null,
  englishDishName: "Known",
  englishRawIngredient: null,
  englishAmount: null,
  englishNote: null,
};

async function snapshot() {
  const customers = buildCustomerSeed([
    { sourceRow: 2, displayName: "Customer <One>", days: DAYS },
  ]);
  const positions = buildMenuPositionSeed(
    [{ sourceRow: 2, customerDisplayName: "Customer <One>", displayGroup: 1, dishes: DISHES }],
    customers,
    buildRecipeSeed([RECIPE]).seed.recipes,
  ).menuPositions;
  return deriveCustomerMenus(
    { list: () => customers, find: () => null, replace: () => undefined },
    { list: () => positions, find: () => null, replace: () => undefined },
  );
}

describe("Customer Menus View Model", () => {
  it("projects the selected Planning Day and Recipe warnings", async () => {
    const viewModel = projectCustomerMenus({
      phase: "ready",
      selectedDay: "tuesday",
      snapshot: await snapshot(),
    });
    expect(viewModel.caption).toBe("Tuesday Customer Menus");
    expect(viewModel.options.find(({ selected }) => selected)?.value).toBe("tuesday");
    expect(viewModel.rows).toEqual([
      expect.objectContaining({
        displayName: "Customer <One>",
        mealPlanDay: "Skipped",
        items: [expect.objectContaining({ dishName: "Missing <Dish>", missingRecipe: true })],
      }),
    ]);
  });

  it("projects no rows before a snapshot loads", () => {
    expect(
      projectCustomerMenus({ phase: "loading", selectedDay: "monday", snapshot: null }).rows,
    ).toEqual([]);
  });
});
