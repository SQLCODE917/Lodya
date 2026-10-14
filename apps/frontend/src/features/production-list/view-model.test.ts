import { deriveProductionList, type MenuPosition, type Recipe } from "@lodya/core";
import { describe, expect, it } from "vitest";

import { projectProductionList } from "./view-model.js";

const emptyAssignments = (): MenuPosition["assignments"] => ({
  monday: null,
  tuesday: null,
  wednesday: null,
  thursday: null,
  friday: null,
  saturday: null,
  sunday: null,
  nextMonday: null,
});

async function snapshot() {
  const known: Recipe = {
    sourceKey: "zh:Known <Dish>",
    chineseName: "Known <Dish>",
    englishName: "Known & Good",
    firstSourceRow: 2,
    components: [],
  };
  const position: MenuPosition = {
    menuPositionId: "menu-position:2",
    sourceRow: 2,
    customerId: "customer:2",
    customerDisplayName: "Customer",
    position: 1,
    displayGroup: 1,
    assignments: {
      ...emptyAssignments(),
      monday: {
        planningDay: "monday",
        dishName: "Known <Dish>",
        recipeSourceKey: "zh:Known <Dish>",
      },
    },
  };
  return deriveProductionList(
    { list: () => [position], find: () => null, replace: () => undefined },
    { list: () => [known], find: () => null, replace: () => undefined },
  );
}

describe("Production List View Model", () => {
  it("projects the selected list into display values", async () => {
    const viewModel = projectProductionList({
      phase: "ready",
      selectedDay: "monday",
      snapshot: await snapshot(),
    });
    expect(viewModel.empty).toBe(false);
    expect(viewModel.caption).toBe("Monday Production List");
    expect(viewModel.rows).toEqual([
      expect.objectContaining({
        displayGroup: "1",
        dishName: "Known <Dish>",
        englishName: "Known & Good",
        quantity: "1",
        status: "ready",
        warnings: {
          missingRecipe: false,
          missingChineseName: false,
          missingEnglishName: false,
        },
      }),
    ]);
  });

  it("maps each Core warning code to the affected cell and warning row status", async () => {
    const base = await snapshot();
    const warningKey = {
      planningDay: "monday" as const,
      displayGroup: 1,
      dishName: "Known <Dish>",
    };
    const viewModel = projectProductionList({
      phase: "ready",
      selectedDay: "monday",
      snapshot: {
        ...base,
        warnings: [
          { ...warningKey, code: "MISSING_RECIPE", message: "Missing Recipe." },
          { ...warningKey, code: "MISSING_CHINESE_NAME", message: "Missing Chinese name." },
          { ...warningKey, code: "MISSING_ENGLISH_NAME", message: "Missing English name." },
        ],
      },
    });

    expect(viewModel.rows[0]).toEqual(
      expect.objectContaining({
        status: "warning",
        warnings: {
          missingRecipe: true,
          missingChineseName: true,
          missingEnglishName: true,
        },
      }),
    );
  });

  it("projects an absent and an empty snapshot", async () => {
    expect(
      projectProductionList({ phase: "loading", selectedDay: "monday", snapshot: null }).rows,
    ).toEqual([]);
    const empty = await deriveProductionList(
      { list: () => [], find: () => null, replace: () => undefined },
      { list: () => [], find: () => null, replace: () => undefined },
    );
    expect(
      projectProductionList({ phase: "ready", selectedDay: "monday", snapshot: empty }).empty,
    ).toBe(true);
  });
});
