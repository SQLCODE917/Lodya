import type { EditableSettings } from "@lodya/core";

export const SETTINGS_HEADERS = [
  "Free Tastings SKU",
  "1-Day Tasting SKU",
  "Healthy Meals SKU",
  "Planning Date",
] as const;

const COLUMNS = ["A", "B", "C", "D", "E"] as const;

export class WorkbookSettingsSheetError extends Error {
  readonly code = "WORKBOOK_SETTINGS_SHEET_INVALID";
  readonly sheet = "Enum";

  constructor(
    readonly cell: string,
    message: string,
    options?: ErrorOptions,
  ) {
    super(message, options);
    this.name = "WorkbookSettingsSheetError";
  }
}

function cell(column: number, row: number): string {
  return `${COLUMNS[column] ?? "A"}${row}`;
}

function sku(value: unknown, address: string): string | null {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value !== "string") {
    throw new WorkbookSettingsSheetError(address, `Enum!${address} must contain text or be empty.`);
  }
  return value;
}

function calendarDate(value: unknown, address: string): string {
  if (!(value instanceof Date) || Number.isNaN(value.valueOf())) {
    throw new WorkbookSettingsSheetError(address, `Enum!${address} must contain a valid date.`);
  }
  return value.toISOString().slice(0, 10);
}

export function mapSettingsSheet(rows: readonly (readonly unknown[])[]): EditableSettings {
  const header = rows[0];
  if (header === undefined) throw new WorkbookSettingsSheetError("A1", "The Enum sheet is empty.");
  SETTINGS_HEADERS.forEach((expected, index) => {
    if (header[index] !== expected) {
      const address = cell(index, 1);
      throw new WorkbookSettingsSheetError(
        address,
        `Enum!${address} must have the exact header "${expected}".`,
      );
    }
  });
  if (rows[1]?.[4] !== "<-- From") {
    throw new WorkbookSettingsSheetError("E2", 'Enum!E2 must contain the exact marker "<-- From".');
  }
  if (rows[2]?.[4] !== "<-- To") {
    throw new WorkbookSettingsSheetError("E3", 'Enum!E3 must contain the exact marker "<-- To".');
  }

  const lists = [0, 1, 2].map((column) =>
    rows
      .slice(1)
      .map((row, index) => sku(row[column], cell(column, index + 2)))
      .filter((value): value is string => value !== null),
  );
  return {
    freeTastingSkus: lists[0] ?? [],
    oneDayTastingSkus: lists[1] ?? [],
    healthyMealSkus: lists[2] ?? [],
    planningDateFrom: calendarDate(rows[1]?.[3], "D2"),
    planningDateTo: calendarDate(rows[2]?.[3], "D3"),
  };
}
