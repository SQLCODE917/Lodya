import { isRecipe, type Recipe, type RecipeCatalogPort, type RecipeComponent } from "@lodya/core";
import type { DatabaseSync } from "node:sqlite";

type RecipeRow = Readonly<{
  source_key: string;
  chinese_name: string | null;
  english_name: string | null;
  first_source_row: number;
}>;

type ComponentRow = Readonly<{
  recipe_key: string;
  source_row: number;
  chinese_dish_name: string | null;
  raw_ingredient: string | null;
  raw_amount: string | null;
  cooked_ingredient: string | null;
  cooked_amount: string | null;
  chinese_note: string | null;
  english_dish_name: string | null;
  english_raw_ingredient: string | null;
  english_amount: string | null;
  english_note: string | null;
}>;

export class MalformedStoredRecipeError extends Error {
  readonly code = "MALFORMED_STORED_RECIPE";

  constructor(readonly recipeKey: string) {
    super(`Stored Recipe "${recipeKey}" is invalid.`);
    this.name = "MalformedStoredRecipeError";
  }
}

export function mapComponentRow(row: ComponentRow): RecipeComponent {
  return {
    sourceRow: row.source_row,
    chineseDishName: row.chinese_dish_name,
    rawIngredient: row.raw_ingredient,
    rawAmount: row.raw_amount,
    cookedIngredient: row.cooked_ingredient,
    cookedAmount: row.cooked_amount,
    chineseNote: row.chinese_note,
    englishDishName: row.english_dish_name,
    englishRawIngredient: row.english_raw_ingredient,
    englishAmount: row.english_amount,
    englishNote: row.english_note,
  };
}

export function mapRecipeRow(row: RecipeRow, components: readonly ComponentRow[]): Recipe {
  const recipe: Recipe = {
    sourceKey: row.source_key,
    chineseName: row.chinese_name,
    englishName: row.english_name,
    firstSourceRow: row.first_source_row,
    components: components.map(mapComponentRow),
  };
  if (!isRecipe(recipe)) throw new MalformedStoredRecipeError(row.source_key);
  return recipe;
}

function loadRecipes(database: DatabaseSync, recipeKey?: string): Recipe[] {
  const filter = recipeKey === undefined ? "" : " WHERE source_key = ?";
  const recipeStatement = database.prepare(`
    SELECT source_key, chinese_name, english_name, first_source_row
    FROM recipes${filter}
    ORDER BY first_source_row
  `);
  const recipeRows = (recipeKey === undefined
    ? recipeStatement.all()
    : recipeStatement.all(recipeKey)) as unknown as RecipeRow[];
  if (recipeRows.length === 0) return [];

  const componentStatement = database.prepare(`
    SELECT
      recipes.source_key AS recipe_key,
      recipe_components.source_row,
      recipe_components.chinese_dish_name,
      recipe_components.raw_ingredient,
      recipe_components.raw_amount,
      recipe_components.cooked_ingredient,
      recipe_components.cooked_amount,
      recipe_components.chinese_note,
      recipe_components.english_dish_name,
      recipe_components.english_raw_ingredient,
      recipe_components.english_amount,
      recipe_components.english_note
    FROM recipe_components
    JOIN recipes ON recipes.id = recipe_components.recipe_id
    ${recipeKey === undefined ? "" : "WHERE recipes.source_key = ?"}
    ORDER BY recipe_components.source_row
  `);
  const componentRows = (recipeKey === undefined
    ? componentStatement.all()
    : componentStatement.all(recipeKey)) as unknown as ComponentRow[];
  return recipeRows.map((row) =>
    mapRecipeRow(
      row,
      componentRows.filter(({ recipe_key }) => recipe_key === row.source_key),
    ),
  );
}

export class SqliteRecipeCatalog implements RecipeCatalogPort {
  constructor(private readonly database: DatabaseSync) {}

  list(): readonly Recipe[] {
    return loadRecipes(this.database);
  }

  find(recipeKey: string): Recipe | null {
    return loadRecipes(this.database, recipeKey)[0] ?? null;
  }

  replace(recipe: Recipe): void {
    this.database.exec("BEGIN IMMEDIATE");
    try {
      const recipeResult = this.database
        .prepare("UPDATE recipes SET chinese_name = ?, english_name = ? WHERE source_key = ?")
        .run(recipe.chineseName, recipe.englishName, recipe.sourceKey);
      if (recipeResult.changes !== 1) throw new Error("Recipe update target disappeared.");

      const updateComponent = this.database.prepare(`
        UPDATE recipe_components
        SET
          chinese_dish_name = ?,
          raw_ingredient = ?,
          raw_amount = ?,
          cooked_ingredient = ?,
          cooked_amount = ?,
          chinese_note = ?,
          english_dish_name = ?,
          english_raw_ingredient = ?,
          english_amount = ?,
          english_note = ?
        WHERE source_row = ?
          AND recipe_id = (SELECT id FROM recipes WHERE source_key = ?)
      `);
      for (const component of recipe.components) {
        const result = updateComponent.run(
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
          component.sourceRow,
          recipe.sourceKey,
        );
        if (result.changes !== 1) throw new Error("Recipe Component update target disappeared.");
      }
      this.database.exec("COMMIT");
    } catch (error) {
      this.database.exec("ROLLBACK");
      throw error;
    }
  }
}
