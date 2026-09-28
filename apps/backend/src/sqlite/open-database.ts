import { mkdir } from "node:fs/promises";
import { dirname } from "node:path";
import { DatabaseSync } from "node:sqlite";

import { runMigrations } from "./migrations.js";

export async function openDatabase(databasePath: string): Promise<DatabaseSync> {
  if (databasePath !== ":memory:") await mkdir(dirname(databasePath), { recursive: true });
  const database = new DatabaseSync(databasePath, { timeout: 5_000 });
  try {
    database.exec("PRAGMA foreign_keys = ON");
    if (databasePath !== ":memory:") database.exec("PRAGMA journal_mode = WAL");
    runMigrations(database);
    return database;
  } catch (error) {
    /* v8 ignore next -- SQLite startup failure is a defensive resource-cleanup boundary. */
    database.close();
    throw error;
  }
}
