import { createHash } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";

import { migrateRecipeCatalog, SqliteMigrationError } from "./sqlite-recipe-migration.js";

export const CUSTOMER_CONSTRAINTS_MIGRATION = Object.freeze({
  version: 2,
  name: "002_customer_constraints",
  sql: `
CREATE TABLE customers (
  id TEXT PRIMARY KEY,
  display_name TEXT NOT NULL
) STRICT;

CREATE TABLE customer_constraints (
  customer_id TEXT NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  position INTEGER NOT NULL CHECK (position >= 0),
  constraint_tag TEXT NOT NULL CHECK (length(constraint_tag) > 0),
  PRIMARY KEY (customer_id, constraint_tag),
  UNIQUE (customer_id, position)
) STRICT;
`,
});

export function migrateCustomerConstraints(database: DatabaseSync): void {
  migrateRecipeCatalog(database);
  const migration = CUSTOMER_CONSTRAINTS_MIGRATION;
  const checksum = createHash("sha256").update(migration.sql).digest("hex");
  const applied = database
    .prepare("SELECT name, checksum FROM lodya_schema_migrations WHERE version = ?")
    .get(migration.version) as Readonly<{ name: unknown; checksum: unknown }> | undefined;
  if (applied !== undefined) {
    if (applied.name !== migration.name || applied.checksum !== checksum) {
      throw new SqliteMigrationError(migration.version);
    }
    return;
  }

  database.exec("BEGIN IMMEDIATE");
  try {
    database.exec(migration.sql);
    database
      .prepare("INSERT INTO lodya_schema_migrations (version, name, checksum) VALUES (?, ?, ?)")
      .run(migration.version, migration.name, checksum);
    database.exec("COMMIT");
  } catch (error) {
    database.exec("ROLLBACK");
    throw error;
  }
}
