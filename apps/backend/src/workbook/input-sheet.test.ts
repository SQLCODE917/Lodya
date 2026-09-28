import { describe, expect, it } from "vitest";

import { INPUT_HEADERS, WorkbookInputSheetError, mapInputSheet } from "./input-sheet.js";

describe("Input Workbook adapter", () => {
  it("maps exact whitespace headers, empty dishes, Next Monday, and blank source rows", () => {
    expect(
      mapInputSheet([
        INPUT_HEADERS,
        ["Customer", "Dish A", "", null, "Dish D", "", "", "", "Dish Next", 3],
        [],
        ["Customer", "", "", "", "", "", "", "", "", 1],
      ]),
    ).toEqual([
      {
        sourceRow: 2,
        customerDisplayName: "Customer",
        displayGroup: 3,
        dishes: {
          monday: "Dish A",
          tuesday: null,
          wednesday: null,
          thursday: "Dish D",
          friday: null,
          saturday: null,
          sunday: null,
          nextMonday: "Dish Next",
        },
      },
      {
        sourceRow: 4,
        customerDisplayName: "Customer",
        displayGroup: 1,
        dishes: {
          monday: null,
          tuesday: null,
          wednesday: null,
          thursday: null,
          friday: null,
          saturday: null,
          sunday: null,
          nextMonday: null,
        },
      },
    ]);
  });

  it.each([
    [[], "A1"],
    [[["Customer", ...INPUT_HEADERS.slice(1)]], "A1"],
    [[INPUT_HEADERS, ["", "Dish", "", "", "", "", "", "", "", 1]], "A2"],
    [[INPUT_HEADERS, ["Customer", 42, "", "", "", "", "", "", "", 1]], "B2"],
    [[INPUT_HEADERS, ["Customer", "", "", "", "", "", "", "", "", "one"]], "J2"],
  ] as const)("reports exact malformed cells %#", (rows, cell) => {
    expect(() => mapInputSheet(rows as readonly (readonly unknown[])[])).toThrowError(
      WorkbookInputSheetError,
    );
    try {
      mapInputSheet(rows as readonly (readonly unknown[])[]);
    } catch (error) {
      expect((error as WorkbookInputSheetError).cell).toBe(cell);
    }
  });
});
