import type { RequestListener } from "node:http";

import { createApiHandler } from "./api-handler.js";
import { openDatabase } from "./sqlite/open-database.js";

export type LodyaApplication = Readonly<{
  apiHandler: RequestListener;
  close(): void;
}>;

export async function openLodyaApplication(databasePath: string): Promise<LodyaApplication> {
  const database = await openDatabase(databasePath);

  let closed = false;
  return {
    apiHandler: createApiHandler(),
    close() {
      if (closed) return;
      closed = true;
      database.close();
    },
  };
}
