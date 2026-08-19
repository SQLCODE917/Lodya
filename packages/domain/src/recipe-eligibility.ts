import type { Customer } from "./customer.js";
import type { Recipe } from "./recipe.js";

export type RecipeEligibilityExclusion = Readonly<{
  recipe: Recipe;
  excludedConstraintTag: string;
}>;

export type RecipeEligibilityResult = Readonly<{
  eligibleRecipes: readonly Recipe[];
  exclusions: readonly RecipeEligibilityExclusion[];
}>;

export function evaluateRecipeEligibility(
  customer: Customer,
  recipes: readonly Recipe[],
): RecipeEligibilityResult {
  const constraintTags: ReadonlySet<string> = new Set(
    customer.constraints.map(({ constraintTag }) => constraintTag),
  );
  const eligibleRecipes: Recipe[] = [];
  const exclusions: RecipeEligibilityExclusion[] = [];

  for (const recipe of recipes) {
    const excludedConstraintTag = recipe.customerConstraintTags.find((tag) =>
      constraintTags.has(tag),
    );
    if (excludedConstraintTag === undefined) {
      eligibleRecipes.push(recipe);
    } else {
      exclusions.push(Object.freeze({ recipe, excludedConstraintTag }));
    }
  }

  return Object.freeze({
    eligibleRecipes: Object.freeze(eligibleRecipes),
    exclusions: Object.freeze(exclusions),
  });
}
