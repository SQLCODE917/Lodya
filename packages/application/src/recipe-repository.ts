import type { Recipe, RecipeId } from "@lodya/domain";

export type RecipeInsertResult = Readonly<{ kind: "inserted" }> | Readonly<{ kind: "conflict" }>;

export type RecipeReplaceResult = Readonly<{ kind: "replaced" }> | Readonly<{ kind: "not_found" }>;

export interface RecipeRepository {
  list(): Promise<readonly Recipe[]>;
  find(id: RecipeId): Promise<Recipe | null>;
  insert(recipe: Recipe): Promise<RecipeInsertResult>;
  replace(recipe: Recipe): Promise<RecipeReplaceResult>;
}
