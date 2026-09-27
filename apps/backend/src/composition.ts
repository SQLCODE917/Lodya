import { mkdir } from "node:fs/promises";
import type { RequestListener } from "node:http";
import { dirname } from "node:path";
import { DatabaseSync } from "node:sqlite";

import { createApiHandler } from "./api-handler.js";

export type LodyaApplication = Readonly<{
  apiHandler: RequestListener;
  close(): void;
}>;

export async function openLodyaApplication(databasePath: string): Promise<LodyaApplication> {
  if (databasePath !== ":memory:") await mkdir(dirname(databasePath), { recursive: true });
  const database = new DatabaseSync(databasePath, { timeout: 5_000 });
  try {
    database.exec("PRAGMA foreign_keys = ON");
    if (databasePath !== ":memory:") database.exec("PRAGMA journal_mode = WAL");
  } catch (error) {
    /* v8 ignore next -- SQLite PRAGMA failure is a defensive resource-cleanup boundary. */
    database.close();
    throw error;
  }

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
