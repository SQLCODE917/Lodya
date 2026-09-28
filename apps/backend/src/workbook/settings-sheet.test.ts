import { readSheet } from "read-excel-file/node";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { readSettingsSheet } from "./read-settings-sheet.js";
import {
  SETTINGS_HEADERS,
  WorkbookSettingsSheetError,
  mapSettingsSheet,
} from "./settings-sheet.js";

vi.mock("read-excel-file/node", () => ({ readSheet: vi.fn() }));
const mockedReadSheet = vi.mocked(readSheet);

function rows(): unknown[][] {
  return [
    [...SETTINGS_HEADERS, null],
    ["FREE", "ONE", "HEALTHY-A", new Date("2026-01-01T00:00:00.000Z"), "<-- From"],
    [null, null, "HEALTHY-B", new Date("2026-01-07T00:00:00.000Z"), "<-- To"],
  ];
}

beforeEach(() => mockedReadSheet.mockReset());

describe("mapSettingsSheet", () => {
  it("maps exact Enum columns, markers, SKU order, and UTC calendar dates", () => {
    expect(mapSettingsSheet(rows())).toEqual({
      freeTastingSkus: ["FREE"],
      oneDayTastingSkus: ["ONE"],
      healthyMealSkus: ["HEALTHY-A", "HEALTHY-B"],
      planningDateFrom: "2026-01-01",
      planningDateTo: "2026-01-07",
    });
  });

  it.each([
    [[], "A1"],
    [[["wrong"]], "A1"],
    [[SETTINGS_HEADERS, [null, null, null, new Date(), "wrong"]], "E2"],
    [
      [
        SETTINGS_HEADERS,
        [null, null, null, new Date(), "<-- From"],
        [null, null, null, new Date(), "wrong"],
      ],
      "E3",
    ],
    [
      [
        SETTINGS_HEADERS,
        [3, null, null, new Date(), "<-- From"],
        [null, null, null, new Date(), "<-- To"],
      ],
      "A2",
    ],
    [
      [
        SETTINGS_HEADERS,
        [null, null, null, "2026-01-01", "<-- From"],
        [null, null, null, new Date(), "<-- To"],
      ],
      "D2",
    ],
  ] as const)("rejects malformed Enum values at the exact cell %#", (source, cell) => {
    expect(() => mapSettingsSheet(source)).toThrowError(WorkbookSettingsSheetError);
    try {
      mapSettingsSheet(source);
    } catch (error) {
      expect(error).toMatchObject({ cell });
    }
  });
});

describe("readSettingsSheet", () => {
  it("reads only the named Enum sheet", async () => {
    mockedReadSheet.mockResolvedValue(rows() as never);
    await expect(readSettingsSheet("/private/lodya.xlsx")).resolves.toMatchObject({
      healthyMealSkus: ["HEALTHY-A", "HEALTHY-B"],
    });
    expect(mockedReadSheet).toHaveBeenCalledWith("/private/lodya.xlsx", "Enum", { trim: false });
  });

  it("preserves mapped diagnostics", async () => {
    mockedReadSheet.mockResolvedValue([["wrong"]] as never);
    await expect(readSettingsSheet("book.xlsx")).rejects.toMatchObject({ cell: "A1" });
  });
});
