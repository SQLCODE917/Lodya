import { readSheet } from "read-excel-file/node";

import { mapRecipeSheet, WorkbookRecipeSheetError } from "./recipe-sheet.js";

export async function readRecipeSheet(workbookPath: string) {
  try {
    return mapRecipeSheet(await readSheet(workbookPath, "Recipes", { trim: false }));
  } catch (error) {
    if (error instanceof WorkbookRecipeSheetError) throw error;
    throw new WorkbookRecipeSheetError(
      "A1",
      `Unable to read the Recipes sheet from "${workbookPath}".`,
      { cause: error },
    );
  }
}
