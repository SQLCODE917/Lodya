import { describe, expect, it, vi } from "vitest";

import type { MenuPositionSourceRow } from "./menu-assignments.js";
import type { RecipeSeedSourceRow } from "./recipe-seed.js";
import { WorkbookSettingsValidationError, seedWorkbook } from "./workbook-seed.js";

const ROW: RecipeSeedSourceRow = {
  sourceRow: 2,
  chineseDishName: "粥",
  rawIngredient: "米",
  rawAmount: null,
  cookedIngredient: null,
  cookedAmount: null,
  chineseNote: null,
  englishDishName: "Congee",
  englishRawIngredient: "Rice",
  englishAmount: null,
  englishNote: null,
};

const SETTINGS = {
  freeTastingSkus: ["FREE"],
  oneDayTastingSkus: ["ONE"],
  healthyMealSkus: ["HEALTHY-A", "HEALTHY-B"],
  planningDateFrom: "2026-01-01",
  planningDateTo: "2026-01-07",
} as const;

const MENU: MenuPositionSourceRow = {
  sourceRow: 2,
  customerDisplayName: "Customer",
  displayGroup: 1,
  dishes: {
    monday: "粥",
    tuesday: "Missing",
    wednesday: null,
    thursday: null,
    friday: null,
    saturday: null,
    sunday: null,
    nextMonday: null,
  },
};

describe("Workbook Seed", () => {
  it("validates and writes Recipes and Editable Settings once", async () => {
    const initialize = vi.fn();
    await expect(
      seedWorkbook(
        [ROW],
        SETTINGS,
        [],
        [
          {
            sourceRow: 2,
            displayName: "Customer",
            days: {
              monday: 1,
              tuesday: null,
              wednesday: null,
              thursday: null,
              friday: null,
              saturday: null,
              sunday: null,
              nextMonday: null,
            },
          },
        ],
        [MENU],
        { initialize },
      ),
    ).resolves.toMatchObject({
      recipeCount: 1,
      componentCount: 1,
      settingValueCount: 6,
      customerCount: 1,
      menuPositionCount: 1,
      menuAssignmentCount: 2,
      missingRecipeWarningCount: 1,
      errorCount: 0,
    });
    expect(initialize).toHaveBeenCalledOnce();
    expect(initialize.mock.calls[0]?.[0]).toMatchObject({
      recipes: [{ sourceKey: "zh:粥" }],
      settings: SETTINGS,
      menuPositions: [{ menuPositionId: "menu-position:2" }],
    });
  });

  it("rejects settings before calling the Store", async () => {
    const initialize = vi.fn();
    await expect(
      seedWorkbook(
        [ROW],
        { ...SETTINGS, planningDateFrom: "2026-02-02", planningDateTo: "2026-02-01" },
        [],
        [],
        [],
        { initialize },
      ),
    ).rejects.toBeInstanceOf(WorkbookSettingsValidationError);
    expect(initialize).not.toHaveBeenCalled();
  });
});
