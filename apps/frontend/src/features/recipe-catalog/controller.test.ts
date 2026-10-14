import { buildRecipeSeed, recipeWarnings } from "@lodya/core";
import { describe, expect, it } from "vitest";
import { changeRecipeEntry } from "./controller.js";
const recipe = buildRecipeSeed([
  {
    sourceRow: 2,
    chineseDishName: "粥",
    rawIngredient: "米",
    rawAmount: "1 cup",
    cookedIngredient: null,
    cookedAmount: null,
    chineseNote: null,
    englishDishName: "Congee",
    englishRawIngredient: "Rice",
    englishAmount: "1 cup",
    englishNote: null,
  },
]).seed.recipes[0];
if (recipe === undefined) throw new Error("Expected a Recipe fixture.");
const entry = { recipe, warnings: recipeWarnings(recipe) };

describe("Recipe cell actions", () => {
  it("maps a component action to a whole Recipe without changing other fields", () => {
    expect(changeRecipeEntry(entry, "2:rawIngredient", "小米").recipe).toMatchObject({
      sourceKey: recipe.sourceKey,
      components: [{ rawIngredient: "小米", rawAmount: "1 cup" }],
    });
  });
  it("maps name actions through the Core rename rule", () => {
    const updated = changeRecipeEntry(entry, "2:englishDishName", "Millet Congee");
    expect(updated.recipe.englishName).toBe("Millet Congee");
    expect(updated.recipe.components[0]?.englishDishName).toBe("Millet Congee");
  });
  it("preserves identity for unchanged, unknown, and missing component actions", () => {
    expect(changeRecipeEntry(entry, "2:rawIngredient", "米")).toBe(entry);
    expect(changeRecipeEntry(entry, "2:unknown", "value")).toBe(entry);
    expect(changeRecipeEntry(entry, "999:rawIngredient", "value")).toBe(entry);
  });
});
