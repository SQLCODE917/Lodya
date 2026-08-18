import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";

import { type Recipe, type RecipeId, validateRecipe } from "@lodya/domain";
import { afterEach, describe, expect, it } from "vitest";

import { mapRecipeToRows, mapRowsToRecipe, RecipeMappingError } from "./sqlite-recipe-mapping.js";
import {
  migrateRecipeCatalog,
  RECIPE_CATALOG_MIGRATION,
  SqliteMigrationError,
} from "./sqlite-recipe-migration.js";
import { openSqliteRecipeStore } from "./sqlite-recipe-repository.js";

const ID = "11111111-1111-4111-8111-111111111111";
const MISSING_ID = "22222222-2222-4222-8222-222222222222" as RecipeId;
const directories: string[] = [];

afterEach(async () => {
  await Promise.all(directories.splice(0).map((directory) => rm(directory, { recursive: true })));
});

async function databasePath(): Promise<string> {
  const directory = await mkdtemp(join(tmpdir(), "lodya-sqlite-recipe-"));
  directories.push(directory);
  return join(directory, "lodya.sqlite");
}

function recipe(overrides: Partial<Omit<Recipe, "id">> = {}): Recipe {
  const result = validateRecipe({
    id: ID,
    name: "Apple Bowl",
    mealTypes: ["BREAKFAST", "SNACK"],
    customerConstraintTags: ["NO_PORK", "NO_LACTOSE"],
    withinMealTags: ["FRUIT", "COLD"],
    betweenDayTags: ["NR2", "NR1"],
    ...overrides,
  });
  if (result.kind !== "valid") throw new Error("test Recipe is invalid");
  return result.recipe;
}

describe("Recipe SQLite migration", () => {
  it("creates canonical storage in an empty database and is idempotent", async () => {
    const path = await databasePath();
    const database = new DatabaseSync(path);
    migrateRecipeCatalog(database);
    migrateRecipeCatalog(database);
    expect(
      database
        .prepare("SELECT name FROM sqlite_schema WHERE type = 'table' ORDER BY name")
        .all()
        .map((row) => row.name),
    ).toEqual(["lodya_schema_migrations", "recipe_meal_types", "recipe_tags", "recipes"]);
    expect(database.prepare("SELECT version, name FROM lodya_schema_migrations").get()).toEqual({
      version: 1,
      name: RECIPE_CATALOG_MIGRATION.name,
    });
    database.close();
  });

  it("rejects a changed applied migration definition", () => {
    const database = new DatabaseSync(":memory:");
    migrateRecipeCatalog(database);
    database.prepare("UPDATE lodya_schema_migrations SET checksum = 'changed'").run();
    expect(() => migrateRecipeCatalog(database)).toThrowError(SqliteMigrationError);
    database.close();
  });

  it("rolls back a failed migration without recording it", () => {
    const database = new DatabaseSync(":memory:");
    database.exec("CREATE TABLE recipes (id TEXT)");
    expect(() => migrateRecipeCatalog(database)).toThrow();
    expect(database.prepare("SELECT * FROM lodya_schema_migrations").all()).toEqual([]);
    database.close();
  });
});

describe("Recipe SQLite mapping", () => {
  it("maps through the named Recipe and row functions without losing order", () => {
    const expected = recipe();
    const rows = mapRecipeToRows(expected);
    expect(mapRowsToRecipe(rows.recipe, rows.mealTypes, rows.tags)).toEqual(expected);
  });

  it("returns an exact error for malformed stored values", () => {
    expect(() =>
      mapRowsToRecipe(
        { id: ID, name: "Apple Bowl" },
        [],
        [{ recipeId: ID, category: "WITHIN_MEAL", position: 0, tag: "lowercase" }],
      ),
    ).toThrowError(
      new RecipeMappingError(ID, [
        {
          path: "/meal_types",
          code: "required",
          message: "Select at least one Meal Type.",
        },
        {
          path: "/within_meal_tags/0",
          code: "invalid_constraint_tag",
          message: "Constraint Tags must use uppercase letters, numbers, and underscores.",
        },
      ]),
    );
  });

  it("reports structural row failures in deterministic order", () => {
    expect(() =>
      mapRowsToRecipe(
        { id: 1, name: null },
        [
          { recipeId: ID, position: 2, mealType: 7 },
          { recipeId: ID, position: 0, mealType: "BREAKFAST" },
        ],
        [{ recipeId: ID, category: "UNKNOWN", position: 0, tag: "TAG" }],
      ),
    ).toThrowError(
      new RecipeMappingError("<unknown>", [
        { path: "/id", code: "invalid_stored_type", message: "Stored value must be text." },
        { path: "/name", code: "invalid_stored_type", message: "Stored value must be text." },
        {
          path: "/meal_types/1",
          code: "invalid_stored_position",
          message: "Stored collection positions must be contiguous from zero.",
        },
        {
          path: "/meal_types/1",
          code: "invalid_stored_type",
          message: "Stored value must be text.",
        },
        {
          path: "/tags/0/category",
          code: "invalid_stored_value",
          message: "Stored tag category is invalid.",
        },
      ]),
    );
  });

  it("rejects a malformed Recipe passed to the row mapper", () => {
    expect(() => mapRecipeToRows({ ...recipe(), name: "" })).toThrowError(RecipeMappingError);
  });
});

describe("SqliteRecipeRepository", () => {
  it("preserves every Recipe field after closing and reopening SQLite", async () => {
    const path = await databasePath();
    const expected = recipe();
    const first = openSqliteRecipeStore(path);
    expect(await first.repository.insert(expected)).toEqual({ kind: "inserted" });
    first.close();

    const reopened = openSqliteRecipeStore(path);
    expect(await reopened.repository.find(expected.id)).toEqual(expected);
    expect(await reopened.repository.list()).toEqual([expected]);
    reopened.close();
  });

  it("returns conflict and not-found outcomes from database state", () => {
    const store = openSqliteRecipeStore(":memory:");
    const expected = recipe();
    return (async () => {
      expect(await store.repository.insert(expected)).toEqual({ kind: "inserted" });
      expect(await store.repository.insert(expected)).toEqual({ kind: "conflict" });
      expect(await store.repository.replace({ ...expected, id: MISSING_ID })).toEqual({
        kind: "not_found",
      });
    })().finally(() => store.close());
  });

  it("atomically replaces all mutable fields", async () => {
    const store = openSqliteRecipeStore(":memory:");
    const original = recipe();
    const updated = recipe({
      name: "Updated Bowl",
      mealTypes: ["DINNER"],
      customerConstraintTags: [],
      withinMealTags: ["HOT"],
      betweenDayTags: [],
    });
    expect(await store.repository.insert(original)).toEqual({ kind: "inserted" });
    expect(await store.repository.replace(updated)).toEqual({ kind: "replaced" });
    expect(await store.repository.find(updated.id)).toEqual(updated);
    store.close();
  });

  it("fails exactly when a stored Recipe has no Meal Type", async () => {
    const store = openSqliteRecipeStore(":memory:");
    store.database.prepare("INSERT INTO recipes (id, name) VALUES (?, ?)").run(ID, "Broken");
    await expect(store.repository.find(ID as RecipeId)).rejects.toMatchObject({
      name: "RecipeMappingError",
      code: "RECIPE_ROW_INVALID",
      recipeId: ID,
      message: `Stored Recipe "${ID}" is invalid: required at /meal_types.`,
    });
    store.close();
  });

  it("enforces stored foreign keys", () => {
    const store = openSqliteRecipeStore(":memory:");
    expect(() =>
      store.database
        .prepare(
          "INSERT INTO recipe_meal_types (recipe_id, position, meal_type) VALUES (?, 0, 'BREAKFAST')",
        )
        .run(ID),
    ).toThrow(/FOREIGN KEY constraint failed/);
    store.close();
  });

  it("rolls back a complete insert when a child row fails", async () => {
    const store = openSqliteRecipeStore(":memory:");
    store.database.exec(`
      CREATE TRIGGER reject_meal_type BEFORE INSERT ON recipe_meal_types
      BEGIN SELECT RAISE(ABORT, 'rejected meal'); END
    `);
    await expect(store.repository.insert(recipe())).rejects.toThrow("rejected meal");
    expect(store.database.prepare("SELECT * FROM recipes").all()).toEqual([]);
    store.close();
  });

  it("rolls back a complete replace when a child row fails", async () => {
    const store = openSqliteRecipeStore(":memory:");
    const original = recipe();
    await store.repository.insert(original);
    store.database.exec(`
      CREATE TRIGGER reject_meal_type BEFORE INSERT ON recipe_meal_types
      BEGIN SELECT RAISE(ABORT, 'rejected meal'); END
    `);
    await expect(store.repository.replace(recipe({ name: "Changed" }))).rejects.toThrow(
      "rejected meal",
    );
    expect(await store.repository.find(original.id)).toEqual(original);
    store.close();
  });
});
