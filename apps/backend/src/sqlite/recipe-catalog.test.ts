import { buildRecipeSeed, updateRecipeCatalog, type RecipeSeedSourceRow } from "@lodya/core";
import { DatabaseSync } from "node:sqlite";
import { afterEach, describe, expect, it } from "vitest";

import { runMigrations } from "./migrations.js";
import {
  MalformedStoredRecipeError,
  SqliteRecipeCatalog,
  mapComponentRow,
  mapRecipeRow,
} from "./recipe-catalog.js";
import { SqliteRecipeSeedStore } from "./recipe-seed-store.js";

const databases: DatabaseSync[] = [];

function sourceRow(
  sourceRowValue: number,
  values: Partial<Omit<RecipeSeedSourceRow, "sourceRow">> = {},
): RecipeSeedSourceRow {
  return {
    sourceRow: sourceRowValue,
    chineseDishName: "粥",
    rawIngredient: null,
    rawAmount: null,
    cookedIngredient: null,
    cookedAmount: null,
    chineseNote: null,
    englishDishName: "Congee",
    englishRawIngredient: null,
    englishAmount: null,
    englishNote: null,
    ...values,
  };
}

function openCatalog(): { database: DatabaseSync; catalog: SqliteRecipeCatalog } {
  const database = new DatabaseSync(":memory:");
  database.exec("PRAGMA foreign_keys = ON");
  runMigrations(database);
  new SqliteRecipeSeedStore(database).initialize(
    buildRecipeSeed([
      sourceRow(2, { rawIngredient: "米", englishRawIngredient: "Rice" }),
      sourceRow(3, { rawIngredient: "水", englishRawIngredient: "Water" }),
    ]).seed,
  );
  databases.push(database);
  return { database, catalog: new SqliteRecipeCatalog(database) };
}

function storedRecipe(catalog: SqliteRecipeCatalog) {
  const stored = catalog.list()[0];
  if (stored === undefined) throw new Error("Expected one seeded Recipe.");
  return stored;
}

afterEach(() => {
  for (const database of databases.splice(0)) database.close();
});

describe("SqliteRecipeCatalog", () => {
  it("maps, lists, finds, and transactionally replaces a Recipe Aggregate", async () => {
    const { catalog } = openCatalog();
    const stored = storedRecipe(catalog);
    expect(catalog.find(stored.sourceKey)).toEqual(stored);

    const result = await updateRecipeCatalog(
      {
        ...stored,
        englishName: "Rice Congee",
        components: stored.components.map((component) => ({
          ...component,
          englishNote: `Row ${component.sourceRow}`,
        })),
      },
      catalog,
    );

    expect(result).toMatchObject({ outcome: "updated" });
    expect(catalog.find(stored.sourceKey)).toMatchObject({
      englishName: "Rice Congee",
      components: [{ englishNote: "Row 2" }, { englishNote: "Row 3" }],
    });
  });

  it("rolls back Recipe and Component values when a component update fails", () => {
    const { database, catalog } = openCatalog();
    const stored = storedRecipe(catalog);
    database.exec(`
      CREATE TRIGGER reject_recipe_component_update
      BEFORE UPDATE ON recipe_components
      WHEN NEW.source_row = 3
      BEGIN
        SELECT RAISE(ABORT, 'injected replacement failure');
      END;
    `);

    expect(() =>
      catalog.replace({
        ...stored,
        englishName: "Changed",
        components: stored.components.map((component) => ({
          ...component,
          englishNote: "Changed",
        })),
      }),
    ).toThrow(/injected replacement failure/);
    expect(catalog.find(stored.sourceKey)).toEqual(stored);
  });

  it("rejects missing update targets", () => {
    const { database, catalog } = openCatalog();
    const stored = storedRecipe(catalog);
    database.prepare("DELETE FROM recipes WHERE source_key = ?").run(stored.sourceKey);
    expect(() => catalog.replace(stored)).toThrow("Recipe update target disappeared.");
  });

  it("rejects malformed deterministic stored values", () => {
    const { database, catalog } = openCatalog();
    database.prepare("UPDATE recipes SET source_key = ''").run();
    expect(() => catalog.list()).toThrowError(MalformedStoredRecipeError);
  });

  it("exposes named row mapping functions", () => {
    const componentRow = {
      recipe_key: "zh:粥",
      source_row: 2,
      chinese_dish_name: "粥",
      raw_ingredient: "米",
      raw_amount: null,
      cooked_ingredient: null,
      cooked_amount: null,
      chinese_note: null,
      english_dish_name: "Congee",
      english_raw_ingredient: "Rice",
      english_amount: null,
      english_note: null,
    };
    const component = mapComponentRow(componentRow);
    expect(
      mapRecipeRow(
        {
          source_key: "zh:粥",
          chinese_name: "粥",
          english_name: "Congee",
          first_source_row: 2,
        },
        [componentRow],
      ),
    ).toMatchObject({ sourceKey: "zh:粥", components: [component] });
  });
});
