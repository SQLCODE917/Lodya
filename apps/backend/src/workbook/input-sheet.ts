import type { MenuPositionSourceRow } from "@lodya/core";

export const INPUT_HEADERS = [
  " ",
  "Monday ",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
  "Monday",
  "OrderToAppearOnDishesByDay",
] as const;

export class WorkbookInputSheetError extends Error {
  readonly code = "WORKBOOK_INPUT_SHEET_INVALID";
  readonly sheet = "Input";

  constructor(
    readonly cell: string,
    message: string,
    options?: ErrorOptions,
  ) {
    super(message, options);
    this.name = "WorkbookInputSheetError";
  }
}

function column(index: number): string {
  return String.fromCharCode(65 + index);
}

function dish(value: unknown, cell: string): string | null {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value !== "string") {
    throw new WorkbookInputSheetError(cell, `Input!${cell} must contain a dish name or be empty.`);
  }
  return value;
}

export function mapInputSheet(rows: readonly (readonly unknown[])[]): MenuPositionSourceRow[] {
  const header = rows[0];
  if (header === undefined) throw new WorkbookInputSheetError("A1", "The Input sheet is empty.");
  INPUT_HEADERS.forEach((expected, index) => {
    if (header[index] !== expected) {
      throw new WorkbookInputSheetError(
        `${column(index)}1`,
        `Input!${column(index)}1 must have the exact header "${expected}".`,
      );
    }
  });

  return rows
    .slice(1)
    .map((row, index) => {
      const sourceRow = index + 2;
      if (!row.some((value) => value !== null && value !== "")) return null;
      if (typeof row[0] !== "string" || row[0].trim().length === 0) {
        throw new WorkbookInputSheetError(
          `A${sourceRow}`,
          `Input!A${sourceRow} must contain a Customer display name.`,
        );
      }
      if (typeof row[9] !== "number" || !Number.isFinite(row[9])) {
        throw new WorkbookInputSheetError(
          `J${sourceRow}`,
          `Input!J${sourceRow} must contain a numeric Display Group.`,
        );
      }
      const dishes = row
        .slice(1, 9)
        .map((value, dayIndex) => dish(value, `${column(dayIndex + 1)}${sourceRow}`));
      return {
        sourceRow,
        customerDisplayName: row[0],
        displayGroup: row[9],
        dishes: {
          monday: dishes[0] ?? null,
          tuesday: dishes[1] ?? null,
          wednesday: dishes[2] ?? null,
          thursday: dishes[3] ?? null,
          friday: dishes[4] ?? null,
          saturday: dishes[5] ?? null,
          sunday: dishes[6] ?? null,
          nextMonday: dishes[7] ?? null,
        },
      };
    })
    .filter((row): row is MenuPositionSourceRow => row !== null);
}
