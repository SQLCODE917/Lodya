import {
  type CustomerId,
  evaluateRecipeEligibility,
  isCustomerId,
  isRecipeId,
  type Recipe,
  type RecipeEligibilityExclusion,
  type RecipeId,
} from "@lodya/domain";

import type { CustomerRepository } from "./customer-repository.js";
import type { RecipeRepository } from "./recipe-repository.js";

export type CustomerRecipeEligibilityInput = Readonly<{
  customerId: string;
  recipeIds: readonly string[];
}>;

export type CustomerRecipeEligibilityIssue = Readonly<{
  path: string;
  code: "required" | "invalid_customer_id" | "invalid_recipe_id" | "duplicate";
  message: string;
}>;

export type CustomerRecipeEligibilityResult =
  | Readonly<{
      kind: "success";
      eligibleRecipes: readonly Recipe[];
      exclusions: readonly RecipeEligibilityExclusion[];
    }>
  | Readonly<{ kind: "validation"; issues: readonly CustomerRecipeEligibilityIssue[] }>
  | Readonly<{ kind: "customer_not_found"; customerId: CustomerId }>
  | Readonly<{ kind: "recipe_not_found"; recipeId: RecipeId }>;

export type CustomerEligibilityUseCase = Readonly<{
  evaluateCustomerRecipeEligibility(
    input: CustomerRecipeEligibilityInput,
  ): Promise<CustomerRecipeEligibilityResult>;
}>;

export function createCustomerEligibilityUseCase(
  customerRepository: CustomerRepository,
  recipeRepository: RecipeRepository,
): CustomerEligibilityUseCase {
  return {
    async evaluateCustomerRecipeEligibility(input) {
      const issues = validateInput(input);
      if (issues.length > 0) return { kind: "validation", issues: Object.freeze(issues) };

      const customerId = input.customerId as CustomerId;
      const customer = await customerRepository.find(customerId);
      if (customer === null) return { kind: "customer_not_found", customerId };

      const recipes: Recipe[] = [];
      for (const id of input.recipeIds) {
        const recipeId = id as RecipeId;
        const recipe = await recipeRepository.find(recipeId);
        if (recipe === null) return { kind: "recipe_not_found", recipeId };
        recipes.push(recipe);
      }

      const result = evaluateRecipeEligibility(customer, recipes);
      return { kind: "success", ...result };
    },
  };
}

function validateInput(input: CustomerRecipeEligibilityInput): CustomerRecipeEligibilityIssue[] {
  const issues: CustomerRecipeEligibilityIssue[] = [];
  if (input.customerId === "") {
    issues.push({
      path: "/customer_id",
      code: "required",
      message: "Enter a Customer reference.",
    });
  } else if (!isCustomerId(input.customerId)) {
    issues.push({
      path: "/customer_id",
      code: "invalid_customer_id",
      message: "Customer references must be canonical lowercase UUID v4 values.",
    });
  }

  const seen = new Set<string>();
  for (const [index, id] of input.recipeIds.entries()) {
    const path = `/recipe_ids/${index}`;
    if (!isRecipeId(id)) {
      issues.push({
        path,
        code: "invalid_recipe_id",
        message: "Recipe references must be canonical lowercase UUID v4 values.",
      });
    } else if (seen.has(id)) {
      issues.push({ path, code: "duplicate", message: "Recipe references must be unique." });
    }
    seen.add(id);
  }
  return issues;
}
