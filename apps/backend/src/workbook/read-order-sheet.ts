import { readSheet } from "read-excel-file/node";

import { mapOrderSheet, WorkbookOrderSheetError } from "./order-sheet.js";

export async function readOrderSheet(workbookPath: string) {
  try {
    return mapOrderSheet(await readSheet(workbookPath, "Orders", { trim: false }));
  } catch (error) {
    if (error instanceof WorkbookOrderSheetError) throw error;
    throw new WorkbookOrderSheetError(
      "A1",
      `Unable to read the Orders sheet from "${workbookPath}".`,
      { cause: error },
    );
  }
}
