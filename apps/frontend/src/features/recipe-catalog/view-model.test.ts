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
  it("projects catalog and draft values without HTML concerns", () => {
    const viewModel = projectRecipeCatalog({
      catalog: CATALOG,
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
      }),
    ]);
    expect(viewModel.warnings).toEqual(["Missing."]);
    expect(viewModel.draft).toMatchObject({
      chineseName: "粥",
      englishName: "",
      components: [expect.objectContaining({ sourceRow: "2" })],
    });
  });

  it("projects an absent catalog and draft", () => {
    expect(
      projectRecipeCatalog({ catalog: null, draft: null, phase: "loading", message: null }),
    ).toEqual({ rows: [], warnings: [], draft: null, phase: "loading", message: "" });
  });
});
