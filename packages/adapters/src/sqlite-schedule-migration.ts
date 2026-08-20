import { createHash } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";

import { migrateCustomerConstraints } from "./sqlite-customer-migration.js";
import { SqliteMigrationError } from "./sqlite-recipe-migration.js";

export const SUBSCRIPTION_OVERLAP_DIAGNOSTIC = "LODY_SUBSCRIPTION_DATE_CONFLICT";

export const PLAN_TEMPLATES_SUBSCRIPTIONS_MIGRATION = Object.freeze({
  version: 3,
  name: "003_plan_templates_and_subscriptions",
  sql: `
CREATE TABLE plan_templates (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL
) STRICT;

CREATE TABLE plan_template_days (
  plan_template_id TEXT NOT NULL REFERENCES plan_templates(id) ON DELETE CASCADE,
  position INTEGER NOT NULL CHECK (position >= 0),
  PRIMARY KEY (plan_template_id, position)
) STRICT;

CREATE TABLE plan_template_meal_requirements (
  plan_template_id TEXT NOT NULL,
  template_day_position INTEGER NOT NULL,
  position INTEGER NOT NULL CHECK (position >= 0),
  meal_type TEXT NOT NULL CHECK (meal_type IN ('BREAKFAST', 'LUNCH', 'DINNER', 'SNACK', 'DRINK')),
  required_recipe_count INTEGER NOT NULL CHECK (required_recipe_count >= 0),
  PRIMARY KEY (plan_template_id, template_day_position, position),
  UNIQUE (plan_template_id, template_day_position, meal_type),
  FOREIGN KEY (plan_template_id, template_day_position)
    REFERENCES plan_template_days(plan_template_id, position) ON DELETE CASCADE
) STRICT;

CREATE TABLE plan_template_fixed_recipes (
  plan_template_id TEXT NOT NULL,
  template_day_position INTEGER NOT NULL,
  meal_requirement_position INTEGER NOT NULL,
  position INTEGER NOT NULL CHECK (position >= 0),
  recipe_id TEXT NOT NULL REFERENCES recipes(id),
  PRIMARY KEY (
    plan_template_id,
    template_day_position,
    meal_requirement_position,
    position
  ),
  UNIQUE (plan_template_id, template_day_position, meal_requirement_position, recipe_id),
  UNIQUE (plan_template_id, template_day_position, recipe_id),
  FOREIGN KEY (plan_template_id, template_day_position, meal_requirement_position)
    REFERENCES plan_template_meal_requirements(
      plan_template_id,
      template_day_position,
      position
    ) ON DELETE CASCADE
) STRICT;

CREATE TABLE subscriptions (
  id TEXT PRIMARY KEY,
  customer_id TEXT NOT NULL REFERENCES customers(id),
  plan_template_id TEXT NOT NULL REFERENCES plan_templates(id),
  start_date TEXT NOT NULL CHECK (
    length(start_date) = 10 AND
    substr(start_date, 5, 1) = '-' AND
    substr(start_date, 8, 1) = '-'
  ),
  end_date TEXT NOT NULL CHECK (
    length(end_date) = 10 AND
    substr(end_date, 5, 1) = '-' AND
    substr(end_date, 8, 1) = '-' AND
    start_date <= end_date
  )
) STRICT;

CREATE TRIGGER subscriptions_reject_overlap_insert
BEFORE INSERT ON subscriptions
WHEN EXISTS (
  SELECT 1 FROM subscriptions AS existing
  WHERE existing.customer_id = NEW.customer_id
    AND existing.id <> NEW.id
    AND existing.start_date <= NEW.end_date
    AND NEW.start_date <= existing.end_date
)
BEGIN
  SELECT RAISE(ABORT, '${SUBSCRIPTION_OVERLAP_DIAGNOSTIC}');
END;

CREATE TRIGGER subscriptions_reject_overlap_update
BEFORE UPDATE ON subscriptions
WHEN EXISTS (
  SELECT 1 FROM subscriptions AS existing
  WHERE existing.customer_id = NEW.customer_id
    AND existing.id <> NEW.id
    AND existing.start_date <= NEW.end_date
    AND NEW.start_date <= existing.end_date
)
BEGIN
  SELECT RAISE(ABORT, '${SUBSCRIPTION_OVERLAP_DIAGNOSTIC}');
END;
`,
});

export function migratePlanTemplatesAndSubscriptions(database: DatabaseSync): void {
  migrateCustomerConstraints(database);
  const migration = PLAN_TEMPLATES_SUBSCRIPTIONS_MIGRATION;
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
