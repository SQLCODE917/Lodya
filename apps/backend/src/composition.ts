import type { RequestListener } from "node:http";

import { createApiHandler } from "./api-handler.js";
import { openDatabase } from "./sqlite/open-database.js";
import { SqliteEditableSettings } from "./sqlite/editable-settings.js";
import { SqliteCustomerDays } from "./sqlite/customer-days.js";
import { SqliteOrderLedger } from "./sqlite/order-ledger.js";
import { SqliteRecipeCatalog } from "./sqlite/recipe-catalog.js";

export type LodyaApplication = Readonly<{
  apiHandler: RequestListener;
  close(): void;
}>;

export async function openLodyaApplication(databasePath: string): Promise<LodyaApplication> {
  const database = await openDatabase(databasePath);
  const recipeCatalog = new SqliteRecipeCatalog(database);
  const editableSettings = new SqliteEditableSettings(database);
  const orderLedger = new SqliteOrderLedger(database);
  const customerDays = new SqliteCustomerDays(database);

  let closed = false;
  return {
    apiHandler: createApiHandler(recipeCatalog, editableSettings, orderLedger, customerDays),
    close() {
      if (closed) return;
      closed = true;
      database.close();
    },
  };
}
