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
        chineseName: "粥",
        englishName: "",
        components: [
          {
            chineseDishName: "粥",
            rawIngredient: "米",
            rawAmount: "1 cup",
            cookedIngredient: "",
            cookedAmount: "",
            chineseNote: "",
            englishDishName: "",
            englishRawIngredient: "Rice",
            englishAmount: "1 cup",
            englishNote: "",
          },
        ],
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
      components: [expect.objectContaining({ sourceRow: "2", number: "1" })],
    });
  });

  it("preserves ingredient order and text while hiding source identity from catalog rows", () => {
    const first = recipe.components[0];
    if (first === undefined) throw new Error("Expected a Recipe ingredient fixture.");
    const second = {
      ...first,
      sourceRow: 47,
      rawIngredient: "Second",
      englishNote: "Keep warm",
    };
    const multiple = { ...recipe, components: [...recipe.components, second] };
    const vm = projectRecipeCatalog({
      catalog: { ...CATALOG, recipes: [multiple] },
      draft: multiple,
      phase: "ready",
      message: null,
    });
    expect(vm.rows[0]?.components.map(({ rawIngredient }) => rawIngredient)).toEqual([
      "米",
      "Second",
    ]);
    expect(vm.rows[0]?.components[1]?.englishNote).toBe("Keep warm");
    expect(vm.rows[0]).not.toHaveProperty("sourceRow");
    expect(vm.rows[0]).not.toHaveProperty("componentCount");
    expect(vm.draft?.components.map(({ sourceRow, number }) => ({ sourceRow, number }))).toEqual([
      { sourceRow: "2", number: "1" },
      { sourceRow: "47", number: "2" },
    ]);
  });

  it("projects an absent catalog and draft", () => {
    expect(
      projectRecipeCatalog({ catalog: null, draft: null, phase: "loading", message: null }),
    ).toEqual({ rows: [], draft: null, phase: "loading", message: "" });
  });

  it("shows the Recipe name for an unnamed ingredient without altering its editor value", () => {
    const named = { ...recipe, englishName: "Congee" };
    const vm = projectRecipeCatalog({
      catalog: { recipes: [named], warnings: [] },
      draft: named,
      phase: "ready",
      message: null,
    });
    expect(vm.rows[0]?.components[0]?.englishDishName).toBe("Congee");
    expect(vm.draft?.components[0]?.values.englishDishName).toBe("");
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
