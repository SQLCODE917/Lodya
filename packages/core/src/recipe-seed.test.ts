import { describe, expect, it, vi } from "vitest";

import {
  buildRecipeSeed,
  RecipeSeedValidationError,
  seedRecipeCatalog,
  type RecipeSeedSourceRow,
} from "./recipe-seed.js";

function row(
  sourceRow: number,
  values: Partial<Omit<RecipeSeedSourceRow, "sourceRow">> = {},
): RecipeSeedSourceRow {
  return {
    sourceRow,
    chineseDishName: null,
    rawIngredient: null,
    rawAmount: null,
    cookedIngredient: null,
    cookedAmount: null,
    chineseNote: null,
    englishDishName: null,
    englishRawIngredient: null,
    englishAmount: null,
    englishNote: null,
    ...values,
  };
}

describe("buildRecipeSeed", () => {
  it("groups rows by exact Chinese name and preserves source order and whitespace", () => {
    const result = buildRecipeSeed([
      row(2, {
        chineseDishName: " 莲藕鸡汤 ",
        rawIngredient: " Chicken ",
      }),
      row(3, {
        chineseDishName: "粥",
        englishDishName: "Congee",
      }),
      row(4, {
        chineseDishName: " 莲藕鸡汤 ",
        rawAmount: " 7.6oz ",
        englishDishName: "Lotus chicken soup",
      }),
    ]);

    expect(result.seed.recipes.map((recipe) => recipe.sourceKey)).toEqual([
      "zh: 莲藕鸡汤 ",
      "zh:粥",
    ]);
    expect(result.seed.recipes[0]).toMatchObject({
      chineseName: " 莲藕鸡汤 ",
      englishName: "Lotus chicken soup",
      firstSourceRow: 2,
    });
    expect(result.seed.recipes[0]?.components.map((component) => component.sourceRow)).toEqual([
      2, 4,
    ]);
    expect(result.seed.recipes[0]?.components[0]?.rawIngredient).toBe(" Chicken ");
    expect(result.seed.recipes[0]?.components[1]?.rawAmount).toBe(" 7.6oz ");
  });

  it("groups English-only rows and emits one warning for each missing translation", () => {
    const result = buildRecipeSeed([
      row(262, {
        englishDishName: "Chicken soup with lotus root and red dates",
        englishRawIngredient: "Chicken Leg",
      }),
      row(263, {
        englishDishName: "Chicken soup with lotus root and red dates",
        englishRawIngredient: "Lotus Root",
      }),
      row(300, { chineseDishName: "红枣茶" }),
    ]);

    expect(result.seed.recipes).toHaveLength(2);
    expect(result.seed.recipes[0]?.components).toHaveLength(2);
    expect(result.diagnostics).toEqual([
      {
        severity: "warning",
        code: "MISSING_CHINESE_NAME",
        sheet: "Recipes",
        cell: "A262",
        message: 'Recipe "Chicken soup with lotus root and red dates" has no Chinese name.',
      },
      {
        severity: "warning",
        code: "MISSING_ENGLISH_NAME",
        sheet: "Recipes",
        cell: "G300",
        message: 'Recipe "红枣茶" has no English name.',
      },
    ]);
  });

  it("maps whitespace-only values to null", () => {
    const result = buildRecipeSeed([
      row(2, {
        chineseDishName: "粥",
        rawIngredient: "  ",
        englishDishName: "Congee",
      }),
    ]);

    expect(result.seed.recipes[0]?.components[0]?.rawIngredient).toBeNull();
    expect(result.diagnostics).toEqual([]);
  });

  it.each([
    {
      name: "a nameless nonempty row",
      rows: [row(2, { rawIngredient: "Rice" })],
      code: "RECIPE_NAME_REQUIRED",
      cell: "A2",
    },
    {
      name: "a non-integer source row",
      rows: [row(2.5, { chineseDishName: "粥" })],
      code: "SOURCE_ROW_INVALID",
      cell: "A2.5",
    },
    {
      name: "a duplicate source row",
      rows: [row(2, { chineseDishName: "粥" }), row(2, { chineseDishName: "汤" })],
      code: "DUPLICATE_SOURCE_ROW",
      cell: "A2",
    },
    {
      name: "conflicting English names",
      rows: [
        row(2, { chineseDishName: "粥", englishDishName: "Congee" }),
        row(3, { chineseDishName: "粥", englishDishName: "Porridge" }),
      ],
      code: "CONFLICTING_ENGLISH_NAME",
      cell: "G3",
    },
  ])("rejects $name", ({ rows, code, cell }) => {
    expect(() => buildRecipeSeed(rows)).toThrowError(RecipeSeedValidationError);
    try {
      buildRecipeSeed(rows);
    } catch (caught) {
      const failure = caught as RecipeSeedValidationError;
      expect(failure.diagnostics[0]).toMatchObject({ code, cell, severity: "error" });
    }
  });
});

describe("seedRecipeCatalog", () => {
  it("writes the complete seed and returns exact counts", async () => {
    const initialize = vi.fn();

    const report = await seedRecipeCatalog(
      [
        row(2, { chineseDishName: "粥", englishDishName: "Congee" }),
        row(3, { chineseDishName: "粥", englishDishName: "Congee" }),
        row(4, { chineseDishName: "汤" }),
      ],
      { initialize },
    );

    expect(initialize).toHaveBeenCalledOnce();
    expect(report).toMatchObject({
      recipeCount: 2,
      componentCount: 3,
      warningCount: 1,
      errorCount: 0,
    });
  });

  it("does not call the store after validation fails", async () => {
    const initialize = vi.fn();

    await expect(
      seedRecipeCatalog([row(2, { rawIngredient: "Rice" })], { initialize }),
    ).rejects.toBeInstanceOf(RecipeSeedValidationError);
    expect(initialize).not.toHaveBeenCalled();
  });
});
