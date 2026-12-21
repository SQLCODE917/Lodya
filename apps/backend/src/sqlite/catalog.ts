import type { DatabaseSync } from "node:sqlite";
import { catalogMealSkus } from "../orders/catalog.js";

export class SqliteCatalog {
  constructor(private readonly database: DatabaseSync) {}
  replace(snapshot: string) {
    this.database
      .prepare(`
        INSERT INTO squarespace_catalog (id, snapshot) VALUES (1, ?)
        ON CONFLICT(id) DO UPDATE SET snapshot = excluded.snapshot, refreshed_at = CURRENT_TIMESTAMP
      `)
      .run(snapshot);
  }
  hasSnapshot() {
    return (
      this.database.prepare("SELECT 1 FROM squarespace_catalog WHERE id = 1").get() !== undefined
    );
  }
  mealSkus() {
    const row = this.database
      .prepare("SELECT snapshot FROM squarespace_catalog WHERE id = 1")
      .get();
    return row ? catalogMealSkus(JSON.parse(String(row.snapshot))) : null;
  }
}
