import { describe, expect, it } from "vitest";

import { mapRecipeSheet, RECIPE_HEADERS, WorkbookRecipeSheetError } from "./recipe-sheet.js";

describe("mapRecipeSheet", () => {
  it("maps columns A through J and preserves one-based source rows", () => {
    const result = mapRecipeSheet([
      [...RECIPE_HEADERS],
      ["粥", "米", 2, null, null, "慢煮", "Congee", "Rice", "2 oz", "Simmer"],
      [],
      [null, null, null, null, null, null, "Soup", "Chicken"],
    ]);

    expect(result).toEqual([
      {
        sourceRow: 2,
        chineseDishName: "粥",
        rawIngredient: "米",
        rawAmount: "2",
        cookedIngredient: null,
        cookedAmount: null,
        chineseNote: "慢煮",
        englishDishName: "Congee",
        englishRawIngredient: "Rice",
        englishAmount: "2 oz",
        englishNote: "Simmer",
      },
      {
        sourceRow: 4,
        chineseDishName: null,
        rawIngredient: null,
        rawAmount: null,
        cookedIngredient: null,
        cookedAmount: null,
        chineseNote: null,
        englishDishName: "Soup",
        englishRawIngredient: "Chicken",
        englishAmount: null,
        englishNote: null,
      },
    ]);
  });

  it("rejects an empty sheet", () => {
    expect(() => mapRecipeSheet([])).toThrowError(
      new WorkbookRecipeSheetError("A1", "The Recipes sheet is empty."),
    );
  });

  it("rejects the first header mismatch with its cell", () => {
    const headers: unknown[] = [...RECIPE_HEADERS];
    headers[2] = "Amount";

    expect(() => mapRecipeSheet([headers])).toThrowError(
      new WorkbookRecipeSheetError("C1", 'Recipes!C1 must have the exact header "Amount/portion".'),
    );
  });

  it.each([true, Number.POSITIVE_INFINITY, new Date("2026-09-27")])(
    "rejects an unsupported cell value %s",
    (value) => {
      expect(() => mapRecipeSheet([[...RECIPE_HEADERS], ["粥", value]])).toThrowError(
        WorkbookRecipeSheetError,
      );
    },
  );
});
