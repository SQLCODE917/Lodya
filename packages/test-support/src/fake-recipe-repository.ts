import type { RecipeInsertResult, RecipeReplaceResult, RecipeRepository } from "@lodya/application";
import type { Recipe, RecipeId } from "@lodya/domain";

export class FakeRecipeRepository implements RecipeRepository {
  readonly records = new Map<RecipeId, Recipe>();

  constructor(recipes: readonly Recipe[] = []) {
    for (const recipe of recipes) this.records.set(recipe.id, recipe);
  }

  async list(): Promise<readonly Recipe[]> {
    return [...this.records.values()];
  }

  async find(id: RecipeId): Promise<Recipe | null> {
    return this.records.get(id) ?? null;
  }

  async insert(recipe: Recipe): Promise<RecipeInsertResult> {
    if (this.records.has(recipe.id)) return { kind: "conflict" };
    this.records.set(recipe.id, recipe);
    return { kind: "inserted" };
  }

  async replace(recipe: Recipe): Promise<RecipeReplaceResult> {
    if (!this.records.has(recipe.id)) return { kind: "not_found" };
    this.records.set(recipe.id, recipe);
    return { kind: "replaced" };
  }
}
