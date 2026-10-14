import { buildRecipeSeed, recipeWarnings } from "@lodya/core";
import { describe, expect, it } from "vitest";
import { createRecordEdit, commitRecord } from "../../shared/editing/record-state.js";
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
if (recipe === undefined) throw new Error("Expected a Recipe fixture.");
const entry = { recipe, warnings: recipeWarnings(recipe) };

describe("Recipe Catalog View Model", () => {
  it("projects every ingredient field with hidden stable identity and warnings", () => {
    const vm = projectRecipeCatalog([createRecordEdit(entry)]);
    expect(vm.headings).toHaveLength(10);
    expect(vm.rows[0]?.cells.map(({ value }) => value)).toEqual([
      "粥",
      "米",
      "1 cup",
      "",
      "",
      "",
      "",
      "Rice",
      "1 cup",
      "",
    ]);
    expect(vm.rows[0]?.cells[6]).toMatchObject({
      key: "2:englishDishName",
      warning: "English name",
      status: "saved",
    });
    expect(vm.rows[0]?.cells[5]?.kind).toBe("multiline");
  });
  it("preserves multiple components and projects pending saves", () => {
    const first = recipe.components[0];
    if (first === undefined) throw new Error("Expected component fixture.");
    const multiple = {
      ...entry,
      recipe: {
        ...recipe,
        components: [first, { ...first, sourceRow: 47, rawIngredient: "Water" }],
      },
    };
    const state = commitRecord(createRecordEdit(entry), multiple);
    const vm = projectRecipeCatalog([state]);
    expect(vm.rows).toHaveLength(2);
    expect(vm.rows[1]?.cells[1]).toMatchObject({
      key: "47:rawIngredient",
      value: "Water",
      status: "saving",
    });
  });
  it("keeps unnamed and zero-component Recipes representable", () => {
    const empty = {
      ...entry,
      recipe: { ...recipe, chineseName: null, englishName: null, components: [] },
    };
    const vm = projectRecipeCatalog([createRecordEdit(empty)]);
    expect(vm.rows[0]?.cells).toHaveLength(10);
    expect(vm.rows[0]?.cells[0]).toMatchObject({ key: "name:chineseDishName", value: "" });
    expect(vm.rows[0]?.cells[1]?.key).toBe("readonly:rawIngredient");
    expect(projectRecipeCatalog([], "loading").rows).toEqual([]);
  });
});
