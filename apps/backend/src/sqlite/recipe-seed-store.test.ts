import { buildRecipeSeed, type RecipeSeedSourceRow } from "@lodya/core";
import { DatabaseSync } from "node:sqlite";
import { afterEach, describe, expect, it } from "vitest";

import {
  APPROVED_SOUP_SCHEMA_VERSION,
  CUSTOMER_SCHEMA_VERSION,
  MENU_SCHEMA_VERSION,
  ORDER_INTAKE_SCHEMA_VERSION,
  ORDER_SCHEMA_VERSION,
  ORDER_SYNC_SCHEMA_VERSION,
  CATALOG_SCHEMA_VERSION,
  PURCHASE_SCHEMA_VERSION,
  ORDER_REVIEW_SCHEMA_VERSION,
  REPORT_WINDOW_SCHEMA_VERSION,
  SCHEDULE_DAYS_SCHEMA_VERSION,
  PENDING_PURCHASE_SCHEMA_VERSION,
  SCHEDULE_CLOSURE_SCHEMA_VERSION,
  RECIPE_SCHEMA_VERSION,
  SETTINGS_SCHEMA_VERSION,
  SERVICE_SCHEDULE_SCHEMA_VERSION,
  runMigrations,
} from "./migrations.js";
import { RecipeSeedAlreadyInitializedError, SqliteRecipeSeedStore } from "./recipe-seed-store.js";

const databases: DatabaseSync[] = [];

function openTestDatabase(): DatabaseSync {
  const database = new DatabaseSync(":memory:");
  database.exec("PRAGMA foreign_keys = ON");
  runMigrations(database);
  databases.push(database);
  return database;
}

function row(
  sourceRow: number,
  values: Partial<Omit<RecipeSeedSourceRow, "sourceRow">>,
): RecipeSeedSourceRow {
  return {
    sourceRow,
    chineseDishName: null,
    rawIngredient: null,
    rawAmount: null,
    cookedIngredient: null,
    cookedAmount: null,
    chineseNote: null,
    englishDishName: null,
    englishRawIngredient: null,
    englishAmount: null,
    englishNote: null,
    ...values,
  };
}

afterEach(() => {
  for (const database of databases.splice(0)) database.close();
});

describe("Recipe migrations", () => {
  it("creates versioned canonical tables and is idempotent", () => {
    const database = openTestDatabase();

    runMigrations(database);

    expect(
      database.prepare("SELECT version, name FROM schema_migrations ORDER BY version").all(),
    ).toEqual([
      { version: RECIPE_SCHEMA_VERSION, name: "workbook_recipe_catalog" },
      { version: SETTINGS_SCHEMA_VERSION, name: "editable_workbook_settings" },
      { version: ORDER_SCHEMA_VERSION, name: "workbook_order_ledger" },
      { version: CUSTOMER_SCHEMA_VERSION, name: "customer_meal_plan_days" },
      { version: MENU_SCHEMA_VERSION, name: "menu_assignments" },
      { version: ORDER_INTAKE_SCHEMA_VERSION, name: "order_intake" },
      { version: SERVICE_SCHEDULE_SCHEMA_VERSION, name: "service_schedules" },
      { version: APPROVED_SOUP_SCHEMA_VERSION, name: "approved_soup_placements" },
      { version: ORDER_SYNC_SCHEMA_VERSION, name: "squarespace_sync" },
      { version: CATALOG_SCHEMA_VERSION, name: "squarespace_catalog" },
      { version: PURCHASE_SCHEMA_VERSION, name: "purchase_evidence" },
      { version: ORDER_REVIEW_SCHEMA_VERSION, name: "order_review" },
      { version: REPORT_WINDOW_SCHEMA_VERSION, name: "report_windows" },
      { version: SCHEDULE_DAYS_SCHEMA_VERSION, name: "schedule_days" },
      { version: PENDING_PURCHASE_SCHEMA_VERSION, name: "pending_manual_purchases" },
      { version: SCHEDULE_CLOSURE_SCHEMA_VERSION, name: "schedule_closure" },
    ]);
    expect(
      database
        .prepare(
          "SELECT name FROM sqlite_master WHERE type = 'table' AND name IN ('recipes', 'recipe_components') ORDER BY name",
        )
        .all(),
    ).toEqual([{ name: "recipe_components" }, { name: "recipes" }]);
  });

  it("rolls back a failed migration without recording its version", () => {
    const database = new DatabaseSync(":memory:");
    databases.push(database);
    database.exec("CREATE TABLE recipes (id INTEGER PRIMARY KEY)");

    expect(() => runMigrations(database)).toThrow(/already exists/);
    expect(database.prepare("SELECT COUNT(*) AS count FROM schema_migrations").get()).toEqual({
      count: 0,
    });
    expect(
      database
        .prepare(
          "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'recipe_components'",
        )
        .get(),
    ).toBeUndefined();
  });
});

describe("SqliteRecipeSeedStore", () => {
  it("stores exact Recipe Component values and source order", () => {
    const database = openTestDatabase();
    const store = new SqliteRecipeSeedStore(database);
    const { seed } = buildRecipeSeed([
      row(2, {
        chineseDishName: " 莲藕汤 ",
        rawIngredient: " Chicken ",
        rawAmount: "7.6 oz",
        cookedIngredient: "Cooked chicken",
        cookedAmount: "4 oz",
        chineseNote: "慢煮",
        englishDishName: "Lotus Soup",
        englishRawIngredient: "Chicken",
        englishAmount: "7.6 oz",
        englishNote: "Simmer",
      }),
      row(4, {
        chineseDishName: " 莲藕汤 ",
        rawAmount: "7.6oz",
        englishDishName: "Lotus Soup",
      }),
      row(7, {
        englishDishName: "Eight treasure congee ",
        englishRawIngredient: "Rice",
      }),
    ]);

    store.initialize(seed);

    expect(
      database
        .prepare(
          `SELECT
            chinese_dish_name,
            raw_ingredient,
            raw_amount,
            cooked_ingredient,
            cooked_amount,
            chinese_note,
            english_dish_name,
            english_raw_ingredient,
            english_amount,
            english_note
          FROM recipe_components
          WHERE source_row = 2`,
        )
        .get(),
    ).toEqual({
      chinese_dish_name: " 莲藕汤 ",
      raw_ingredient: " Chicken ",
      raw_amount: "7.6 oz",
      cooked_ingredient: "Cooked chicken",
      cooked_amount: "4 oz",
      chinese_note: "慢煮",
      english_dish_name: "Lotus Soup",
      english_raw_ingredient: "Chicken",
      english_amount: "7.6 oz",
      english_note: "Simmer",
    });
    expect(
      database
        .prepare(
          "SELECT chinese_name, english_name, first_source_row FROM recipes ORDER BY first_source_row",
        )
        .all(),
    ).toEqual([
      {
        chinese_name: " 莲藕汤 ",
        english_name: "Lotus Soup",
        first_source_row: 2,
      },
      {
        chinese_name: null,
        english_name: "Eight treasure congee ",
        first_source_row: 7,
      },
    ]);
    expect(
      database
        .prepare(
          "SELECT source_row, raw_ingredient, raw_amount, english_raw_ingredient FROM recipe_components ORDER BY source_row",
        )
        .all(),
    ).toEqual([
      {
        source_row: 2,
        raw_ingredient: " Chicken ",
        raw_amount: "7.6 oz",
        english_raw_ingredient: "Chicken",
      },
      {
        source_row: 4,
        raw_ingredient: null,
        raw_amount: "7.6oz",
        english_raw_ingredient: null,
      },
      {
        source_row: 7,
        raw_ingredient: null,
        raw_amount: null,
        english_raw_ingredient: "Rice",
      },
    ]);
    expect(database.prepare("PRAGMA foreign_key_check").all()).toEqual([]);
  });

  it("rejects a second seed without changing existing records", () => {
    const database = openTestDatabase();
    const store = new SqliteRecipeSeedStore(database);
    const { seed } = buildRecipeSeed([
      row(2, { chineseDishName: "粥", englishDishName: "Congee" }),
    ]);
    store.initialize(seed);

    expect(() => store.initialize(seed)).toThrowError(RecipeSeedAlreadyInitializedError);
    expect(database.prepare("SELECT COUNT(*) AS count FROM recipes").get()).toEqual({ count: 1 });
    expect(database.prepare("SELECT COUNT(*) AS count FROM recipe_components").get()).toEqual({
      count: 1,
    });
  });

  it("rolls back both tables after a component write fails", () => {
    const database = openTestDatabase();
    database.exec(`
      CREATE TRIGGER reject_source_row
      BEFORE INSERT ON recipe_components
      WHEN NEW.source_row = 3
      BEGIN
        SELECT RAISE(ABORT, 'injected component failure');
      END;
    `);
    const store = new SqliteRecipeSeedStore(database);
    const { seed } = buildRecipeSeed([
      row(2, { chineseDishName: "粥", englishDishName: "Congee" }),
      row(3, { chineseDishName: "粥", englishDishName: "Congee" }),
    ]);

    expect(() => store.initialize(seed)).toThrow(/injected component failure/);
    expect(database.prepare("SELECT COUNT(*) AS count FROM recipes").get()).toEqual({ count: 0 });
    expect(database.prepare("SELECT COUNT(*) AS count FROM recipe_components").get()).toEqual({
      count: 0,
    });
  });

  it("writes the complete Workbook Seed and rolls it all back after a settings failure", () => {
    const database = openTestDatabase();
    database.exec(`
      CREATE TRIGGER reject_seed_setting
      BEFORE INSERT ON setting_skus
      BEGIN
        SELECT RAISE(ABORT, 'injected setting failure');
      END;
    `);
    const store = new SqliteRecipeSeedStore(database);
    const { seed } = buildRecipeSeed([
      row(2, { chineseDishName: "粥", englishDishName: "Congee" }),
    ]);
    expect(() =>
      store.initialize({
        ...seed,
        settings: {
          freeTastingSkus: ["FREE"],
          oneDayTastingSkus: [],
          healthyMealSkus: [],
          planningDateFrom: "2026-01-01",
          planningDateTo: "2026-01-07",
        },
        orders: [],
        customers: [],
        menuPositions: [],
      }),
    ).toThrow(/injected setting failure/);
    for (const table of [
      "recipes",
      "recipe_components",
      "editable_settings",
      "setting_skus",
      "orders",
      "order_lines",
      "customers",
      "menu_positions",
      "menu_assignments",
    ]) {
      expect(database.prepare(`SELECT COUNT(*) AS count FROM ${table}`).get()).toEqual({
        count: 0,
      });
    }
  });
});
