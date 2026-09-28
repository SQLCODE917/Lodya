import type { CustomerDaysSourceRow } from "@lodya/core";

export const CUSTOMER_DAYS_HEADERS = [
  "Customer Name",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
  "Monday",
] as const;

export class WorkbookCustomerDaysSheetError extends Error {
  readonly code = "WORKBOOK_CUSTOMER_DAYS_SHEET_INVALID";
  readonly sheet = "CustomerDays";
  constructor(
    readonly cell: string,
    message: string,
    options?: ErrorOptions,
  ) {
    super(message, options);
    this.name = "WorkbookCustomerDaysSheetError";
  }
}

function column(index: number) {
  return String.fromCharCode(65 + index);
}

export function mapCustomerDaysSheet(
  rows: readonly (readonly unknown[])[],
): CustomerDaysSourceRow[] {
  const header = rows[0];
  if (header === undefined)
    throw new WorkbookCustomerDaysSheetError("A1", "The CustomerDays sheet is empty.");
  CUSTOMER_DAYS_HEADERS.forEach((expected, index) => {
    if (header[index] !== expected)
      throw new WorkbookCustomerDaysSheetError(
        `${column(index)}1`,
        `CustomerDays!${column(index)}1 must have the exact header "${expected}".`,
      );
  });
  return rows
    .slice(1)
    .map((row, index) => {
      const sourceRow = index + 2;
      if (!row.some((value) => value !== null && value !== "")) return null;
      if (typeof row[0] !== "string" || row[0].trim().length === 0)
        throw new WorkbookCustomerDaysSheetError(
          `A${sourceRow}`,
          `CustomerDays!A${sourceRow} must contain a Customer name.`,
        );
      const values = row.slice(1, 9).map((value, dayIndex) => {
        if (value === null || value === undefined || value === "") return null;
        if (typeof value !== "number" || !Number.isFinite(value))
          throw new WorkbookCustomerDaysSheetError(
            `${column(dayIndex + 1)}${sourceRow}`,
            `CustomerDays!${column(dayIndex + 1)}${sourceRow} must contain a number or be empty.`,
          );
        return value;
      });
      return {
        sourceRow,
        displayName: row[0],
        days: {
          monday: values[0] ?? null,
          tuesday: values[1] ?? null,
          wednesday: values[2] ?? null,
          thursday: values[3] ?? null,
          friday: values[4] ?? null,
          saturday: values[5] ?? null,
          sunday: values[6] ?? null,
          nextMonday: values[7] ?? null,
        },
      };
    })
    .filter((row): row is CustomerDaysSourceRow => row !== null);
}
