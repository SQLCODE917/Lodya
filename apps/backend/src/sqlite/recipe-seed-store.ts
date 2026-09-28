import type { RecipeSeed, RecipeSeedStore } from "@lodya/core";
import type { DatabaseSync } from "node:sqlite";

export class RecipeSeedAlreadyInitializedError extends Error {
  readonly code = "RECIPE_SEED_ALREADY_INITIALIZED";

  constructor() {
    super("The Recipe catalog is already initialized.");
    this.name = "RecipeSeedAlreadyInitializedError";
  }
}

function rowCount(database: DatabaseSync, table: "recipes" | "recipe_components"): number {
  const result = database.prepare(`SELECT COUNT(*) AS count FROM ${table}`).get() as {
    count: number;
  };
  return result.count;
}

export class SqliteRecipeSeedStore implements RecipeSeedStore {
  constructor(private readonly database: DatabaseSync) {}

  initialize(seed: RecipeSeed): void {
    this.database.exec("BEGIN IMMEDIATE");
    try {
      if (
        rowCount(this.database, "recipes") !== 0 ||
        rowCount(this.database, "recipe_components") !== 0
      ) {
        throw new RecipeSeedAlreadyInitializedError();
      }

      const insertRecipe = this.database.prepare(`
        INSERT INTO recipes (
          source_key,
          chinese_name,
          english_name,
          first_source_row
        ) VALUES (?, ?, ?, ?)
      `);
      const insertComponent = this.database.prepare(`
        INSERT INTO recipe_components (
          recipe_id,
          source_row,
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
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);

      for (const recipe of seed.recipes) {
        const recipeResult = insertRecipe.run(
          recipe.sourceKey,
          recipe.chineseName,
          recipe.englishName,
          recipe.firstSourceRow,
        );
        const recipeId = Number(recipeResult.lastInsertRowid);
        for (const component of recipe.components) {
          insertComponent.run(
            recipeId,
            component.sourceRow,
            component.chineseDishName,
            component.rawIngredient,
            component.rawAmount,
            component.cookedIngredient,
            component.cookedAmount,
            component.chineseNote,
            component.englishDishName,
            component.englishRawIngredient,
            component.englishAmount,
            component.englishNote,
          );
        }
      }
      this.database.exec("COMMIT");
    } catch (error) {
      this.database.exec("ROLLBACK");
      throw error;
    }
  }
}
