import { StoreUnavailableError, type DataState, type RuntimeStatePort } from "@lodya/core";
import type { DatabaseSync } from "node:sqlite";

const CANONICAL_TABLES = [
  "recipes",
  "recipe_components",
  "editable_settings",
  "setting_skus",
  "orders",
  "order_lines",
  "customers",
  "menu_positions",
  "menu_assignments",
] as const;

export class SqliteRuntimeState implements RuntimeStatePort {
  constructor(private readonly database: DatabaseSync) {}

  inspect(): DataState {
    try {
      let dataState: DataState = "empty";
      for (const table of CANONICAL_TABLES) {
        const row = this.database.prepare(`SELECT COUNT(*) AS count FROM ${table}`).get() as {
          count: number;
        };
        if (row.count > 0) dataState = "present";
      }
      return dataState;
    } catch (error) {
      throw new StoreUnavailableError({ cause: error });
    }
  }
}
