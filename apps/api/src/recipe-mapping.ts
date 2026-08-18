import type { RecipeJson, RecipeUpdateJson } from "@lodya/api-contracts";
import type { RecipeMutableCandidate } from "@lodya/application";
import type { Recipe, RecipeCandidate } from "@lodya/domain";

export function recipeJsonToCandidate(recipe: RecipeJson): RecipeCandidate {
  return {
    id: recipe.id,
    name: recipe.name,
    mealTypes: recipe.meal_types,
    customerConstraintTags: recipe.customer_constraint_tags,
    withinMealTags: recipe.within_meal_tags,
    betweenDayTags: recipe.between_day_tags,
  };
}

export function recipeUpdateJsonToCandidate(recipe: RecipeUpdateJson): RecipeMutableCandidate {
  return {
    name: recipe.name,
    mealTypes: recipe.meal_types,
    customerConstraintTags: recipe.customer_constraint_tags,
    withinMealTags: recipe.within_meal_tags,
    betweenDayTags: recipe.between_day_tags,
  };
}

export function recipeToJson(recipe: Recipe): RecipeJson {
  return {
    id: recipe.id,
    name: recipe.name,
    meal_types: recipe.mealTypes,
    customer_constraint_tags: recipe.customerConstraintTags,
    within_meal_tags: recipe.withinMealTags,
    between_day_tags: recipe.betweenDayTags,
  };
}
