import { buildRecipeSeed, type RecipeCatalogSnapshot } from "@lodya/core";
import { describe, expect, it } from "vitest";

import { projectRecipeCatalog } from "./view-model.js";

const recipe = buildRecipeSeed([
  {
    sourceRow: 2,
    chineseDishName: "粥",
    rawIngredient: "米",
    rawAmount: "1 cup",
    cookedIngredient: null,
    cookedAmount: null,
    chineseNote: null,
    englishDishName: null,
    englishRawIngredient: "Rice",
    englishAmount: "1 cup",
    englishNote: null,
  },
]).seed.recipes[0];
if (recipe === undefined) throw new Error("Expected one Recipe fixture.");

const CATALOG: RecipeCatalogSnapshot = {
  recipes: [recipe],
  warnings: [{ code: "MISSING_ENGLISH_NAME", recipeKey: recipe.sourceKey, message: "Missing." }],
};

describe("Recipe Catalog View Model", () => {
  it("projects catalog, row warnings, and draft values without HTML concerns", () => {
    const viewModel = projectRecipeCatalog({
      catalog: {
        ...CATALOG,
        warnings: [
          ...CATALOG.warnings,
          {
            code: "MISSING_CHINESE_NAME",
            recipeKey: recipe.sourceKey,
            message: "Also missing.",
          },
        ],
      },
      draft: recipe,
      phase: "ready",
      message: "Saved.",
    });
    expect(viewModel.rows).toEqual([
      expect.objectContaining({
        recipeKey: "zh:粥",
        sourceRow: "2",
        chineseName: "粥",
        englishName: "—",
        componentCount: "1",
        status: "warning",
        warnings: {
          chineseName: true,
          englishName: true,
        },
      }),
    ]);
    expect(viewModel.draft).toMatchObject({
      chineseName: "粥",
      englishName: "",
      components: [expect.objectContaining({ sourceRow: "2" })],
    });
  });

  it("projects an absent catalog and draft", () => {
    expect(
      projectRecipeCatalog({ catalog: null, draft: null, phase: "loading", message: null }),
    ).toEqual({ rows: [], draft: null, phase: "loading", message: "" });
  });

  it("marks a Recipe without matching warnings as ready", () => {
    const viewModel = projectRecipeCatalog({
      catalog: {
        recipes: [recipe],
        warnings: [
          {
            code: "MISSING_ENGLISH_NAME",
            recipeKey: "zh:another-recipe",
            message: "Another Recipe warning.",
          },
        ],
      },
      draft: null,
      phase: "ready",
      message: null,
    });

    expect(viewModel.rows[0]).toMatchObject({
      status: "ready",
      warnings: { chineseName: false, englishName: false },
    });
  });
});
