import type { RecipeSeedSourceRow } from "@lodya/core";

export const RECIPE_HEADERS = [
  "x",
  "Raw ingredient ",
  "Amount/portion",
  "Cooked ingredient ",
  "Amount/portion ",
  "Note",
  "English Dish Name",
  "English Raw Ingredient",
  "English Amount/portion",
  "Note",
] as const;

const COLUMNS = ["A", "B", "C", "D", "E", "F", "G", "H", "I", "J"] as const;

export class WorkbookRecipeSheetError extends Error {
  readonly code = "WORKBOOK_RECIPE_SHEET_INVALID";
  readonly sheet = "Recipes";

  constructor(
    readonly cell: string,
    message: string,
    options?: ErrorOptions,
  ) {
    super(message, options);
    this.name = "WorkbookRecipeSheetError";
  }
}

function cellAddress(columnIndex: number, row: number): string {
  return `${COLUMNS[columnIndex] ?? "A"}${row}`;
}

function sourceValue(value: unknown, cell: string): string | null {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value === "string") return value;
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  throw new WorkbookRecipeSheetError(
    cell,
    `Recipes!${cell} must contain text, a finite number, or an empty value.`,
  );
}

export function mapRecipeSheet(rows: readonly (readonly unknown[])[]): RecipeSeedSourceRow[] {
  const header = rows[0];
  if (header === undefined) {
    throw new WorkbookRecipeSheetError("A1", "The Recipes sheet is empty.");
  }

  for (const [index, expected] of RECIPE_HEADERS.entries()) {
    if (header[index] !== expected) {
      const cell = cellAddress(index, 1);
      throw new WorkbookRecipeSheetError(
        cell,
        `Recipes!${cell} must have the exact header "${expected}".`,
      );
    }
  }

  const sourceRows: RecipeSeedSourceRow[] = [];
  for (let index = 1; index < rows.length; index += 1) {
    const row = rows[index] ?? [];
    const sourceRow = index + 1;
    const values = RECIPE_HEADERS.map((_, columnIndex) =>
      sourceValue(row[columnIndex], cellAddress(columnIndex, sourceRow)),
    );
    if (values.every((value) => value === null)) continue;

    sourceRows.push({
      sourceRow,
      chineseDishName: values[0] ?? null,
      rawIngredient: values[1] ?? null,
      rawAmount: values[2] ?? null,
      cookedIngredient: values[3] ?? null,
      cookedAmount: values[4] ?? null,
      chineseNote: values[5] ?? null,
      englishDishName: values[6] ?? null,
      englishRawIngredient: values[7] ?? null,
      englishAmount: values[8] ?? null,
      englishNote: values[9] ?? null,
    });
  }
  return sourceRows;
}
