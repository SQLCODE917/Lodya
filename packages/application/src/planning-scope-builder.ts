import {
  EXACT_PLANNER_VERSION,
  type CustomerId,
  type CustomerMenu,
  type PlanTemplateId,
  type PlanningScope,
  type PlanningScopeEntry,
  type PlanningValidationIssue,
  type Recipe,
  type RecipeId,
  type ServiceDate,
  previousServiceDate,
  validatePlanningScope,
  validatePriorCustomerMenu,
  validateSearchBudget,
  validateServiceDate,
} from "@lodya/domain";

import type { ActiveSubscriptionQuery } from "./active-subscriptions.js";
import type { PriorCustomerMenuReader } from "./prior-customer-menu-reader.js";
import type { RecipeRepository } from "./recipe-repository.js";

export type BuildPlanningScopeInput = Readonly<{
  serviceDate: string;
  plannerVersion: string;
  searchBudget: Readonly<{ maximumExploredNodes: number }>;
}>;

export type PlanningScopeBuildResult =
  | Readonly<{ kind: "success"; planningScope: PlanningScope }>
  | Readonly<{ kind: "validation"; issues: readonly PlanningValidationIssue[] }>
  | Readonly<{ kind: "customer_not_found"; customerId: CustomerId }>
  | Readonly<{ kind: "plan_template_not_found"; planTemplateId: PlanTemplateId }>
  | Readonly<{ kind: "recipe_not_found"; recipeId: RecipeId; path: string }>
  | Readonly<{
      kind: "prior_customer_menu_invalid";
      customerId: CustomerId;
      serviceDate: ServiceDate;
      issues: readonly PlanningValidationIssue[];
    }>;

export type PlanningScopeBuilder = Readonly<{
  buildPlanningScope(input: BuildPlanningScopeInput): Promise<PlanningScopeBuildResult>;
}>;

export function createPlanningScopeBuilder(
  activeSubscriptionQuery: ActiveSubscriptionQuery,
  recipeRepository: RecipeRepository,
  priorCustomerMenuReader: PriorCustomerMenuReader,
): PlanningScopeBuilder {
  return {
    async buildPlanningScope(input) {
      const dateValidation = validateServiceDate(input.serviceDate);
      if (dateValidation.kind === "invalid") {
        return Object.freeze({
          kind: "validation",
          issues: Object.freeze(
            dateValidation.issues.map(({ path, message }) =>
              Object.freeze({ path, code: "invalid_service_date" as const, message }),
            ),
          ),
        });
      }
      const budgetValidation = validateSearchBudget(input.searchBudget);
      if (budgetValidation.kind === "invalid") {
        return Object.freeze({ kind: "validation", issues: budgetValidation.issues });
      }
      if (input.plannerVersion !== EXACT_PLANNER_VERSION) {
        return validation([
          Object.freeze({
            path: "/planner_version",
            code: "unsupported_planner_version",
            message: `Planner version must be "${EXACT_PLANNER_VERSION}".`,
          }),
        ]);
      }

      const active = await activeSubscriptionQuery.loadActiveSubscriptions({
        serviceDate: dateValidation.serviceDate,
      });
      if (active.kind === "validation") {
        return validation(
          active.issues.map(({ path, message }) =>
            Object.freeze({ path, code: "invalid_service_date" as const, message }),
          ),
        );
      }
      if (active.kind === "customer_not_found") return active;
      if (active.kind === "plan_template_not_found") return active;

      const recipes = [...(await recipeRepository.list())].sort(compareRecipesById);
      const duplicateIssues = duplicateRecipeIssues(recipes);
      if (duplicateIssues.length > 0) return validation(duplicateIssues);

      const activeEntries = [...active.entries].sort((left, right) =>
        compareText(left.subscription.id, right.subscription.id),
      );
      const recipeIds = new Set(recipes.map(({ id }) => id));
      for (const [entryIndex, entry] of activeEntries.entries()) {
        for (const [
          requirementIndex,
          requirement,
        ] of entry.templateDay.mealRequirements.entries()) {
          for (const [recipeIndex, recipeId] of requirement.fixedRecipeIds.entries()) {
            if (!recipeIds.has(recipeId)) {
              return Object.freeze({
                kind: "recipe_not_found",
                recipeId,
                path: `/entries/${entryIndex}/template_day/meal_requirements/${requirementIndex}/fixed_recipe_ids/${recipeIndex}`,
              });
            }
          }
        }
      }

      const previousDate = previousServiceDate(dateValidation.serviceDate);
      const entries: PlanningScopeEntry[] = [];
      for (const entry of activeEntries) {
        let priorCustomerMenu: CustomerMenu | null = null;
        if (previousDate !== null) {
          const prior = await priorCustomerMenuReader.findCustomerMenu(
            entry.customer.id,
            previousDate,
          );
          if (prior !== null) {
            const priorValidation = validatePriorCustomerMenu(prior, {
              customer: entry.customer,
              serviceDate: previousDate,
              recipes,
            });
            if (priorValidation.kind === "invalid") {
              return Object.freeze({
                kind: "prior_customer_menu_invalid",
                customerId: entry.customer.id,
                serviceDate: previousDate,
                issues: priorValidation.issues,
              });
            }
            priorCustomerMenu = priorValidation.customerMenu;
          }
        }
        entries.push(
          Object.freeze({
            ...entry,
            priorCustomerMenu,
          }),
        );
      }

      return fromScopeValidation(
        validatePlanningScope({
          serviceDate: dateValidation.serviceDate,
          entries,
          recipes,
          plannerVersion: input.plannerVersion,
          searchBudget: budgetValidation.searchBudget,
        }),
      );
    },
  };
}

function duplicateRecipeIssues(recipes: readonly Recipe[]): PlanningValidationIssue[] {
  const issues: PlanningValidationIssue[] = [];
  for (let index = 1; index < recipes.length; index += 1) {
    if (recipes[index]?.id === recipes[index - 1]?.id) {
      issues.push(
        Object.freeze({
          path: `/recipes/${index}/id`,
          code: "duplicate",
          message: "Planning Scope Recipes must use ascending unique identifiers.",
        }),
      );
    }
  }
  return issues;
}

function fromScopeValidation(
  result: ReturnType<typeof validatePlanningScope>,
): PlanningScopeBuildResult {
  return result.kind === "valid"
    ? Object.freeze({ kind: "success", planningScope: result.planningScope })
    : validation(result.issues);
}

function validation(issues: readonly PlanningValidationIssue[]): PlanningScopeBuildResult {
  return Object.freeze({ kind: "validation", issues: Object.freeze([...issues]) });
}

function compareRecipesById(left: Recipe, right: Recipe): number {
  return compareText(left.id, right.id);
}

function compareText(left: string, right: string): number {
  if (left < right) return -1;
  if (left > right) return 1;
  return 0;
}
