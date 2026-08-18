import { createHash } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";

export const RECIPE_CATALOG_MIGRATION = Object.freeze({
  version: 1,
  name: "001_recipe_catalog",
  sql: `
CREATE TABLE recipes (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL
) STRICT;

CREATE TABLE recipe_meal_types (
  recipe_id TEXT NOT NULL REFERENCES recipes(id) ON DELETE CASCADE,
  position INTEGER NOT NULL CHECK (position >= 0),
  meal_type TEXT NOT NULL CHECK (meal_type IN ('BREAKFAST', 'LUNCH', 'DINNER', 'SNACK', 'DRINK')),
  PRIMARY KEY (recipe_id, meal_type),
  UNIQUE (recipe_id, position)
) STRICT;

CREATE TABLE recipe_tags (
  recipe_id TEXT NOT NULL REFERENCES recipes(id) ON DELETE CASCADE,
  category TEXT NOT NULL CHECK (category IN ('CUSTOMER_CONSTRAINT', 'WITHIN_MEAL', 'BETWEEN_DAY')),
  position INTEGER NOT NULL CHECK (position >= 0),
  tag TEXT NOT NULL,
  PRIMARY KEY (recipe_id, category, tag),
  UNIQUE (recipe_id, category, position)
) STRICT;
`,
});

export class SqliteMigrationError extends Error {
  readonly code = "SQLITE_MIGRATION_MISMATCH";

  constructor(version: number) {
    super(`SQLite migration ${version} does not match its applied definition.`);
    this.name = "SqliteMigrationError";
  }
}

export function migrateRecipeCatalog(database: DatabaseSync): void {
  database.exec(`
CREATE TABLE IF NOT EXISTS lodya_schema_migrations (
  version INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  checksum TEXT NOT NULL
) STRICT;
`);

  const checksum = createHash("sha256").update(RECIPE_CATALOG_MIGRATION.sql).digest("hex");
  const applied = database
    .prepare("SELECT name, checksum FROM lodya_schema_migrations WHERE version = ?")
    .get(RECIPE_CATALOG_MIGRATION.version) as
    | Readonly<{ name: unknown; checksum: unknown }>
    | undefined;
  if (applied !== undefined) {
    if (applied.name !== RECIPE_CATALOG_MIGRATION.name || applied.checksum !== checksum) {
      throw new SqliteMigrationError(RECIPE_CATALOG_MIGRATION.version);
    }
    return;
  }

  database.exec("BEGIN IMMEDIATE");
  try {
    database.exec(RECIPE_CATALOG_MIGRATION.sql);
    database
      .prepare("INSERT INTO lodya_schema_migrations (version, name, checksum) VALUES (?, ?, ?)")
      .run(RECIPE_CATALOG_MIGRATION.version, RECIPE_CATALOG_MIGRATION.name, checksum);
    database.exec("COMMIT");
  } catch (error) {
    database.exec("ROLLBACK");
    throw error;
  }
}
