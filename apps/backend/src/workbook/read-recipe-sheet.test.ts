import { readSheet } from "read-excel-file/node";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { readRecipeSheet } from "./read-recipe-sheet.js";
import { RECIPE_HEADERS, WorkbookRecipeSheetError } from "./recipe-sheet.js";

vi.mock("read-excel-file/node", () => ({ readSheet: vi.fn() }));

const mockedReadSheet = vi.mocked(readSheet);

beforeEach(() => {
  mockedReadSheet.mockReset();
});

describe("readRecipeSheet", () => {
  it("reads only the named Recipes sheet and maps its rows", async () => {
    mockedReadSheet.mockResolvedValue([
      [...RECIPE_HEADERS],
      ["粥", "米", null, null, null, null, "Congee"],
    ] as never);

    await expect(readRecipeSheet("/private/lodya.xlsx")).resolves.toMatchObject([
      { sourceRow: 2, chineseDishName: "粥", englishDishName: "Congee" },
    ]);
    expect(mockedReadSheet).toHaveBeenCalledWith("/private/lodya.xlsx", "Recipes", {
      trim: false,
    });
  });

  it("preserves a mapped cell diagnostic", async () => {
    mockedReadSheet.mockResolvedValue([["wrong"]] as never);

    await expect(readRecipeSheet("/private/lodya.xlsx")).rejects.toMatchObject({
      code: "WORKBOOK_RECIPE_SHEET_INVALID",
      cell: "A1",
    });
  });

  it("wraps a decoder failure without exposing its details", async () => {
    mockedReadSheet.mockRejectedValue(new Error("private zip detail"));

    await expect(readRecipeSheet("/private/lodya.xlsx")).rejects.toEqual(
      new WorkbookRecipeSheetError(
        "A1",
        'Unable to read the Recipes sheet from "/private/lodya.xlsx".',
        { cause: new Error("private zip detail") },
      ),
    );
  });
});
