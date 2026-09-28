import { readSheet } from "read-excel-file/node";

import { mapSettingsSheet, WorkbookSettingsSheetError } from "./settings-sheet.js";

export async function readSettingsSheet(workbookPath: string) {
  try {
    return mapSettingsSheet(await readSheet(workbookPath, "Enum", { trim: false }));
  } catch (error) {
    if (error instanceof WorkbookSettingsSheetError) throw error;
    throw new WorkbookSettingsSheetError(
      "A1",
      `Unable to read the Enum sheet from "${workbookPath}".`,
      { cause: error },
    );
  }
}
