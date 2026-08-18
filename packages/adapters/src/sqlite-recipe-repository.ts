import { DatabaseSync } from "node:sqlite";

import type { RecipeInsertResult, RecipeReplaceResult, RecipeRepository } from "@lodya/application";
import type { Recipe, RecipeId } from "@lodya/domain";

import {
  mapRecipeToRows,
  mapRowsToRecipe,
  type SqliteMealTypeRow,
  type SqliteRecipeRow,
  type SqliteRecipeTagRow,
} from "./sqlite-recipe-mapping.js";
import { migrateRecipeCatalog } from "./sqlite-recipe-migration.js";

export type SqliteRecipeStore = Readonly<{
  database: DatabaseSync;
  repository: RecipeRepository;
  close(): void;
}>;

export function openSqliteRecipeStore(databasePath: string): SqliteRecipeStore {
  const database = new DatabaseSync(databasePath, { timeout: 5_000 });
  try {
    database.exec("PRAGMA foreign_keys = ON");
    if (databasePath !== ":memory:") database.exec("PRAGMA journal_mode = WAL");
    migrateRecipeCatalog(database);
  } catch (error) {
    database.close();
    throw error;
  }
  return {
    database,
    repository: new SqliteRecipeRepository(database),
    close: () => database.close(),
  };
}

export class SqliteRecipeRepository implements RecipeRepository {
  constructor(private readonly database: DatabaseSync) {}

  async list(): Promise<readonly Recipe[]> {
    const recipeRows = this.database
      .prepare("SELECT id, name FROM recipes ORDER BY id")
      .all() as SqliteRecipeRow[];
    const mealRows = this.database
      .prepare(
        "SELECT recipe_id AS recipeId, position, meal_type AS mealType FROM recipe_meal_types ORDER BY recipe_id, position",
      )
      .all() as SqliteMealTypeRow[];
    const tagRows = this.database
      .prepare(
        "SELECT recipe_id AS recipeId, category, position, tag FROM recipe_tags ORDER BY recipe_id, category, position",
      )
      .all() as SqliteRecipeTagRow[];

    return recipeRows.map((recipeRow) =>
      mapRowsToRecipe(
        recipeRow,
        mealRows.filter((row) => row.recipeId === recipeRow.id),
        tagRows.filter((row) => row.recipeId === recipeRow.id),
      ),
    );
  }

  async find(id: RecipeId): Promise<Recipe | null> {
    const recipeRow = this.database.prepare("SELECT id, name FROM recipes WHERE id = ?").get(id) as
      | SqliteRecipeRow
      | undefined;
    if (recipeRow === undefined) return null;
    const mealRows = this.database
      .prepare(
        "SELECT recipe_id AS recipeId, position, meal_type AS mealType FROM recipe_meal_types WHERE recipe_id = ? ORDER BY position",
      )
      .all(id) as SqliteMealTypeRow[];
    const tagRows = this.database
      .prepare(
        "SELECT recipe_id AS recipeId, category, position, tag FROM recipe_tags WHERE recipe_id = ? ORDER BY category, position",
      )
      .all(id) as SqliteRecipeTagRow[];
    return mapRowsToRecipe(recipeRow, mealRows, tagRows);
  }

  async insert(recipe: Recipe): Promise<RecipeInsertResult> {
    const rows = mapRecipeToRows(recipe);
    this.database.exec("BEGIN IMMEDIATE");
    try {
      const inserted = this.database
        .prepare("INSERT OR IGNORE INTO recipes (id, name) VALUES (?, ?)")
        .run(rows.recipe.id, rows.recipe.name);
      if (Number(inserted.changes) === 0) {
        this.database.exec("COMMIT");
        return { kind: "conflict" };
      }
      this.insertCollections(rows);
      this.database.exec("COMMIT");
      return { kind: "inserted" };
    } catch (error) {
      this.database.exec("ROLLBACK");
      throw error;
    }
  }

  async replace(recipe: Recipe): Promise<RecipeReplaceResult> {
    const rows = mapRecipeToRows(recipe);
    this.database.exec("BEGIN IMMEDIATE");
    try {
      const replaced = this.database
        .prepare("UPDATE recipes SET name = ? WHERE id = ?")
        .run(rows.recipe.name, rows.recipe.id);
      if (Number(replaced.changes) === 0) {
        this.database.exec("COMMIT");
        return { kind: "not_found" };
      }
      this.database.prepare("DELETE FROM recipe_meal_types WHERE recipe_id = ?").run(recipe.id);
      this.database.prepare("DELETE FROM recipe_tags WHERE recipe_id = ?").run(recipe.id);
      this.insertCollections(rows);
      this.database.exec("COMMIT");
      return { kind: "replaced" };
    } catch (error) {
      this.database.exec("ROLLBACK");
      throw error;
    }
  }

  private insertCollections(rows: ReturnType<typeof mapRecipeToRows>): void {
    const insertMealType = this.database.prepare(
      "INSERT INTO recipe_meal_types (recipe_id, position, meal_type) VALUES (?, ?, ?)",
    );
    for (const row of rows.mealTypes) {
      insertMealType.run(row.recipeId, row.position, row.mealType);
    }
    const insertTag = this.database.prepare(
      "INSERT INTO recipe_tags (recipe_id, category, position, tag) VALUES (?, ?, ?, ?)",
    );
    for (const row of rows.tags) {
      insertTag.run(row.recipeId, row.category, row.position, row.tag);
    }
  }
}
