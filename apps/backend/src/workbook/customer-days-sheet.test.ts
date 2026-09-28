import { describe, expect, it } from "vitest";

import {
  CUSTOMER_DAYS_HEADERS,
  WorkbookCustomerDaysSheetError,
  mapCustomerDaysSheet,
} from "./customer-days-sheet.js";

describe("CustomerDays Workbook adapter", () => {
  it("maps the duplicated Monday header to Next Monday and preserves blank source rows", () => {
    expect(
      mapCustomerDaysSheet([
        CUSTOMER_DAYS_HEADERS,
        ["First", 1, "", 3, null, 8, "", "", 12],
        [],
        ["Second", "", 4, "", "", "", "", "", ""],
      ]),
    ).toEqual([
      {
        sourceRow: 2,
        displayName: "First",
        days: {
          monday: 1,
          tuesday: null,
          wednesday: 3,
          thursday: null,
          friday: 8,
          saturday: null,
          sunday: null,
          nextMonday: 12,
        },
      },
      {
        sourceRow: 4,
        displayName: "Second",
        days: {
          monday: null,
          tuesday: 4,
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
    [[...[CUSTOMER_DAYS_HEADERS.slice(0, 8), "Next Monday"]], "I1"],
    [[CUSTOMER_DAYS_HEADERS, ["", 1]], "A2"],
    [[CUSTOMER_DAYS_HEADERS, ["Customer", "bad"]], "B2"],
  ] as const)("reports the exact invalid cell %#", (rows, cell) => {
    expect(() => mapCustomerDaysSheet(rows as readonly (readonly unknown[])[])).toThrowError(
      WorkbookCustomerDaysSheetError,
    );
    try {
      mapCustomerDaysSheet(rows as readonly (readonly unknown[])[]);
    } catch (error) {
      expect((error as WorkbookCustomerDaysSheetError).cell).toBe(cell);
    }
  });
});
