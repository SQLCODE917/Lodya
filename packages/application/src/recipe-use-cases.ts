import {
  type Recipe,
  type RecipeCandidate,
  type RecipeId,
  type RecipeValidationIssue,
  validateRecipe,
} from "@lodya/domain";

import type { RecipeRepository } from "./recipe-repository.js";

export type RecipeMutableCandidate = Omit<RecipeCandidate, "id">;

export type ListRecipesResult = Readonly<{
  kind: "success";
  recipes: readonly Recipe[];
}>;

export type CreateRecipeResult =
  | Readonly<{ kind: "success"; recipe: Recipe }>
  | Readonly<{ kind: "validation"; issues: readonly RecipeValidationIssue[] }>
  | Readonly<{ kind: "conflict"; id: RecipeId }>;

export type UpdateRecipeResult =
  | Readonly<{ kind: "success"; recipe: Recipe }>
  | Readonly<{ kind: "validation"; issues: readonly RecipeValidationIssue[] }>
  | Readonly<{ kind: "not_found"; id: RecipeId }>;

export type RecipeUseCases = Readonly<{
  listRecipes(): Promise<ListRecipesResult>;
  createRecipe(candidate: RecipeCandidate): Promise<CreateRecipeResult>;
  updateRecipe(id: string, candidate: RecipeMutableCandidate): Promise<UpdateRecipeResult>;
}>;

export function createRecipeUseCases(repository: RecipeRepository): RecipeUseCases {
  return {
    async listRecipes() {
      const recipes = [...(await repository.list())].sort(compareRecipes);
      return { kind: "success", recipes: Object.freeze(recipes) };
    },

    async createRecipe(candidate) {
      const validation = validateRecipe(candidate);
      if (validation.kind === "invalid") {
        return { kind: "validation", issues: validation.issues };
      }

      const result = await repository.insert(validation.recipe);
      return result.kind === "conflict"
        ? { kind: "conflict", id: validation.recipe.id }
        : { kind: "success", recipe: validation.recipe };
    },

    async updateRecipe(id, candidate) {
      const validation = validateRecipe({ id, ...candidate });
      if (validation.kind === "invalid") {
        return { kind: "validation", issues: validation.issues };
      }

      const result = await repository.replace(validation.recipe);
      return result.kind === "not_found"
        ? { kind: "not_found", id: validation.recipe.id }
        : { kind: "success", recipe: validation.recipe };
    },
  };
}

function compareRecipes(left: Recipe, right: Recipe): number {
  const byName = compareText(left.name, right.name);
  return byName === 0 ? compareText(left.id, right.id) : byName;
}

function compareText(left: string, right: string): number {
  if (left < right) return -1;
  if (left > right) return 1;
  return 0;
}
