import { createHash } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";

import { SqliteMigrationError } from "./sqlite-recipe-migration.js";
import { migratePlanTemplatesAndSubscriptions } from "./sqlite-schedule-migration.js";

export const PLAN_REVISION_IMMUTABLE_DIAGNOSTIC = "LODY_PLAN_REVISION_IMMUTABLE";

export const KITCHEN_PLAN_PERSISTENCE_MIGRATION = Object.freeze({
  version: 4,
  name: "004_kitchen_plan_persistence",
  sql: `
CREATE TABLE plan_revisions (
  id TEXT PRIMARY KEY,
  service_date TEXT NOT NULL CHECK (
    length(service_date) = 10 AND
    substr(service_date, 5, 1) = '-' AND
    substr(service_date, 8, 1) = '-'
  ),
  revision_number INTEGER NOT NULL CHECK (revision_number > 0),
  reason TEXT NOT NULL CHECK (length(reason) > 0 AND reason = trim(reason)),
  source TEXT NOT NULL CHECK (source IN ('planner', 'manual')),
  planner_version TEXT,
  daily_dish_count INTEGER NOT NULL CHECK (daily_dish_count >= 0),
  optimal_daily_dish_count INTEGER CHECK (optimal_daily_dish_count >= 0),
  UNIQUE (service_date, id),
  UNIQUE (service_date, revision_number),
  CHECK (
    (source = 'planner' AND planner_version = 'lodya-exact-v1' AND
      optimal_daily_dish_count = daily_dish_count) OR
    (source = 'manual' AND planner_version IS NULL AND optimal_daily_dish_count IS NULL)
  )
) STRICT;

CREATE TABLE stored_plans (
  service_date TEXT PRIMARY KEY,
  current_revision_id TEXT NOT NULL,
  FOREIGN KEY (service_date, current_revision_id)
    REFERENCES plan_revisions(service_date, id)
    DEFERRABLE INITIALLY DEFERRED
) STRICT;

CREATE TABLE plan_revision_menus (
  revision_id TEXT NOT NULL REFERENCES plan_revisions(id),
  position INTEGER NOT NULL CHECK (position >= 0),
  subscription_id TEXT NOT NULL REFERENCES subscriptions(id),
  customer_id TEXT NOT NULL REFERENCES customers(id),
  PRIMARY KEY (revision_id, position),
  UNIQUE (revision_id, subscription_id),
  UNIQUE (revision_id, customer_id)
) STRICT;

CREATE TABLE plan_revision_meals (
  revision_id TEXT NOT NULL,
  menu_position INTEGER NOT NULL,
  position INTEGER NOT NULL CHECK (position >= 0),
  meal_type TEXT NOT NULL CHECK (meal_type IN ('BREAKFAST', 'LUNCH', 'DINNER', 'SNACK', 'DRINK')),
  PRIMARY KEY (revision_id, menu_position, position),
  UNIQUE (revision_id, menu_position, meal_type),
  FOREIGN KEY (revision_id, menu_position)
    REFERENCES plan_revision_menus(revision_id, position)
) STRICT;

CREATE TABLE plan_revision_assignments (
  revision_id TEXT NOT NULL,
  menu_position INTEGER NOT NULL,
  meal_position INTEGER NOT NULL,
  position INTEGER NOT NULL CHECK (position >= 0),
  recipe_id TEXT NOT NULL REFERENCES recipes(id),
  PRIMARY KEY (revision_id, menu_position, meal_position, position),
  UNIQUE (revision_id, menu_position, recipe_id),
  FOREIGN KEY (revision_id, menu_position, meal_position)
    REFERENCES plan_revision_meals(revision_id, menu_position, position)
) STRICT;

CREATE TABLE plan_revision_dish_requirements (
  revision_id TEXT NOT NULL REFERENCES plan_revisions(id),
  position INTEGER NOT NULL CHECK (position >= 0),
  recipe_id TEXT NOT NULL REFERENCES recipes(id),
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  PRIMARY KEY (revision_id, position),
  UNIQUE (revision_id, recipe_id)
) STRICT;

CREATE TRIGGER stored_plans_reject_delete
BEFORE DELETE ON stored_plans
BEGIN SELECT RAISE(ABORT, '${PLAN_REVISION_IMMUTABLE_DIAGNOSTIC}'); END;

CREATE TRIGGER stored_plans_reject_service_date_update
BEFORE UPDATE OF service_date ON stored_plans
BEGIN SELECT RAISE(ABORT, '${PLAN_REVISION_IMMUTABLE_DIAGNOSTIC}'); END;

CREATE TRIGGER plan_revisions_reject_update
BEFORE UPDATE ON plan_revisions
BEGIN SELECT RAISE(ABORT, '${PLAN_REVISION_IMMUTABLE_DIAGNOSTIC}'); END;

CREATE TRIGGER plan_revisions_reject_delete
BEFORE DELETE ON plan_revisions
BEGIN SELECT RAISE(ABORT, '${PLAN_REVISION_IMMUTABLE_DIAGNOSTIC}'); END;

CREATE TRIGGER plan_revision_menus_reject_update
BEFORE UPDATE ON plan_revision_menus
BEGIN SELECT RAISE(ABORT, '${PLAN_REVISION_IMMUTABLE_DIAGNOSTIC}'); END;

CREATE TRIGGER plan_revision_menus_reject_delete
BEFORE DELETE ON plan_revision_menus
BEGIN SELECT RAISE(ABORT, '${PLAN_REVISION_IMMUTABLE_DIAGNOSTIC}'); END;

CREATE TRIGGER plan_revision_meals_reject_update
BEFORE UPDATE ON plan_revision_meals
BEGIN SELECT RAISE(ABORT, '${PLAN_REVISION_IMMUTABLE_DIAGNOSTIC}'); END;

CREATE TRIGGER plan_revision_meals_reject_delete
BEFORE DELETE ON plan_revision_meals
BEGIN SELECT RAISE(ABORT, '${PLAN_REVISION_IMMUTABLE_DIAGNOSTIC}'); END;

CREATE TRIGGER plan_revision_assignments_reject_update
BEFORE UPDATE ON plan_revision_assignments
BEGIN SELECT RAISE(ABORT, '${PLAN_REVISION_IMMUTABLE_DIAGNOSTIC}'); END;

CREATE TRIGGER plan_revision_assignments_reject_delete
BEFORE DELETE ON plan_revision_assignments
BEGIN SELECT RAISE(ABORT, '${PLAN_REVISION_IMMUTABLE_DIAGNOSTIC}'); END;

CREATE TRIGGER plan_revision_dish_requirements_reject_update
BEFORE UPDATE ON plan_revision_dish_requirements
BEGIN SELECT RAISE(ABORT, '${PLAN_REVISION_IMMUTABLE_DIAGNOSTIC}'); END;

CREATE TRIGGER plan_revision_dish_requirements_reject_delete
BEFORE DELETE ON plan_revision_dish_requirements
BEGIN SELECT RAISE(ABORT, '${PLAN_REVISION_IMMUTABLE_DIAGNOSTIC}'); END;
`,
});

export function migrateKitchenPlanPersistence(database: DatabaseSync): void {
  migratePlanTemplatesAndSubscriptions(database);
  const migration = KITCHEN_PLAN_PERSISTENCE_MIGRATION;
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
