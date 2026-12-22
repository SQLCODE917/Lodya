import { mkdir } from "node:fs/promises";
import { dirname } from "node:path";
import { DatabaseSync } from "node:sqlite";

import { upgradePurchases } from "./purchase-upgrade.js";
import { runMigrations } from "./migrations.js";

export function openDatabase(databasePath: string, timeZone?: string) {
  return open(databasePath, (db) => upgradePurchases(db, timeZone));
}

export function openSeedDatabase(databasePath: string) {
  return open(databasePath);
}

async function open(
  databasePath: string,
  initialize?: (db: DatabaseSync) => void,
): Promise<DatabaseSync> {
  if (databasePath !== ":memory:") await mkdir(dirname(databasePath), { recursive: true });
  const database = new DatabaseSync(databasePath, { timeout: 5_000 });
  try {
    database.exec("PRAGMA foreign_keys = ON");
    if (databasePath !== ":memory:") database.exec("PRAGMA journal_mode = WAL");
    runMigrations(database);
    initialize?.(database);
    return database;
  } catch (error) {
    database.close();
    throw error;
  }
}
