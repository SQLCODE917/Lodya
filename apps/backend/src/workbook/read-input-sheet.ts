import { readSheet } from "read-excel-file/node";

import { mapInputSheet, WorkbookInputSheetError } from "./input-sheet.js";

export async function readInputSheet(workbookPath: string) {
  try {
    return mapInputSheet(await readSheet(workbookPath, "Input", { trim: false }));
  } catch (error) {
    if (error instanceof WorkbookInputSheetError) throw error;
    throw new WorkbookInputSheetError(
      "A1",
      `Unable to read the Input sheet from "${workbookPath}".`,
      { cause: error },
    );
  }
}
