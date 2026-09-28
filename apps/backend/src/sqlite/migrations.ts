import type { DatabaseSync } from "node:sqlite";

type Migration = Readonly<{
  version: number;
  name: string;
  sql: string;
}>;

export const RECIPE_SCHEMA_VERSION = 1;
export const SETTINGS_SCHEMA_VERSION = 2;

const MIGRATIONS: readonly Migration[] = [
  {
    version: RECIPE_SCHEMA_VERSION,
    name: "workbook_recipe_catalog",
    sql: `
      CREATE TABLE recipes (
        id INTEGER PRIMARY KEY,
        source_key TEXT NOT NULL UNIQUE,
        chinese_name TEXT,
        english_name TEXT,
        first_source_row INTEGER NOT NULL UNIQUE,
        CHECK (chinese_name IS NOT NULL OR english_name IS NOT NULL)
      );

      CREATE TABLE recipe_components (
        id INTEGER PRIMARY KEY,
        recipe_id INTEGER NOT NULL REFERENCES recipes(id) ON DELETE CASCADE,
        source_row INTEGER NOT NULL UNIQUE,
        chinese_dish_name TEXT,
        raw_ingredient TEXT,
        raw_amount TEXT,
        cooked_ingredient TEXT,
        cooked_amount TEXT,
        chinese_note TEXT,
        english_dish_name TEXT,
        english_raw_ingredient TEXT,
        english_amount TEXT,
        english_note TEXT
      );

      CREATE INDEX recipe_components_recipe_source
        ON recipe_components(recipe_id, source_row);
    `,
  },
  {
    version: SETTINGS_SCHEMA_VERSION,
    name: "editable_workbook_settings",
    sql: `
      CREATE TABLE editable_settings (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        planning_date_from TEXT NOT NULL,
        planning_date_to TEXT NOT NULL
      );

      CREATE TABLE setting_skus (
        category TEXT NOT NULL CHECK (
          category IN ('free_tasting', 'one_day_tasting', 'healthy_meal')
        ),
        position INTEGER NOT NULL CHECK (position >= 0),
        sku TEXT NOT NULL CHECK (length(sku) > 0),
        PRIMARY KEY (category, position),
        UNIQUE (category, sku)
      );
    `,
  },
];

export function runMigrations(database: DatabaseSync): void {
  database.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY,
      name TEXT NOT NULL UNIQUE,
      applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
  `);
  const hasMigration = database.prepare("SELECT 1 FROM schema_migrations WHERE version = ?");
  const recordMigration = database.prepare(
    "INSERT INTO schema_migrations (version, name) VALUES (?, ?)",
  );

  for (const migration of MIGRATIONS) {
    if (hasMigration.get(migration.version) !== undefined) continue;
    database.exec("BEGIN IMMEDIATE");
    try {
      database.exec(migration.sql);
      recordMigration.run(migration.version, migration.name);
      database.exec("COMMIT");
    } catch (error) {
      database.exec("ROLLBACK");
      throw error;
    }
  }
}
