import { readSheet } from "read-excel-file/node";
import { mapCustomerDaysSheet, WorkbookCustomerDaysSheetError } from "./customer-days-sheet.js";

export async function readCustomerDaysSheet(workbookPath: string) {
  try {
    return mapCustomerDaysSheet(await readSheet(workbookPath, "CustomerDays", { trim: false }));
  } catch (error) {
    if (error instanceof WorkbookCustomerDaysSheetError) throw error;
    throw new WorkbookCustomerDaysSheetError(
      "A1",
      `Unable to read the CustomerDays sheet from "${workbookPath}".`,
      { cause: error },
    );
  }
}
