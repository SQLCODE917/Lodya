import {
  EXACT_PLANNER_VERSION,
  MEAL_TYPES,
  type Customer,
  type CustomerMenu,
  type MealType,
  type PlanningScope,
  type PlanningScopeEntry,
  type Recipe,
  type ServiceDate,
  type TemplateDay,
  validateCustomer,
  validateCustomerMenu,
  validatePlanTemplate,
  validatePlanningScope,
  validateRecipe,
  validateSubscription,
} from "@lodya/domain";

export function uuid(index: number): string {
  const text = index.toString(16).padStart(8, "0");
  return `${text}-0000-4000-8000-${index.toString(16).padStart(12, "0")}`;
}

export function createPlanningRecipe(
  index: number,
  mealTypes: readonly MealType[] = ["BREAKFAST"],
  overrides: Partial<{
    name: string;
    customerConstraintTags: readonly string[];
    withinMealTags: readonly string[];
    betweenDayTags: readonly string[];
  }> = {},
): Recipe {
  const result = validateRecipe({
    id: uuid(index),
    name: overrides.name ?? `Recipe ${index}`,
    mealTypes,
    customerConstraintTags: overrides.customerConstraintTags ?? [],
    withinMealTags: overrides.withinMealTags ?? [],
    betweenDayTags: overrides.betweenDayTags ?? [],
  });
  if (result.kind === "invalid") throw new Error(JSON.stringify(result.issues));
  return result.recipe;
}

export function createPlanningCustomer(
  index: number,
  constraintTags: readonly string[] = [],
): Customer {
  const result = validateCustomer({
    id: uuid(1_000 + index),
    displayName: `Customer ${index}`,
    constraints: constraintTags.map((constraintTag) => ({ constraintTag })),
  });
  if (result.kind === "invalid") throw new Error(JSON.stringify(result.issues));
  return result.customer;
}

export function createTemplateDay(
  requiredCounts: Partial<Record<MealType, number>> = { BREAKFAST: 1 },
  fixedRecipeIds: Partial<Record<MealType, readonly string[]>> = {},
): TemplateDay {
  const result = validatePlanTemplate({
    id: uuid(2_000),
    name: "Planning Template",
    templateDays: [
      {
        mealRequirements: MEAL_TYPES.map((mealType) => ({
          mealType,
          requiredRecipeCount: requiredCounts[mealType] ?? 0,
          fixedRecipeIds: fixedRecipeIds[mealType] ?? [],
        })),
      },
    ],
  });
  if (result.kind === "invalid") throw new Error(JSON.stringify(result.issues));
  return result.planTemplate.templateDays[0] as TemplateDay;
}

export function createPlanningEntry(
  index: number,
  templateDay: TemplateDay = createTemplateDay(),
  overrides: Partial<{
    customer: Customer;
    priorCustomerMenu: CustomerMenu | null;
    startDate: ServiceDate;
  }> = {},
): PlanningScopeEntry {
  const customer = overrides.customer ?? createPlanningCustomer(index);
  const subscription = validateSubscription({
    id: uuid(3_000 + index),
    customerId: customer.id,
    planTemplateId: uuid(2_000),
    startDate: overrides.startDate ?? ("2026-03-01" as ServiceDate),
    endDate: "2026-03-31",
  });
  if (subscription.kind === "invalid") throw new Error(JSON.stringify(subscription.issues));
  return Object.freeze({
    subscription: subscription.subscription,
    customer,
    templateDayPosition: 0,
    templateDay,
    priorCustomerMenu: overrides.priorCustomerMenu ?? null,
  });
}

export function createPlanningScope(
  entries: readonly PlanningScopeEntry[],
  recipes: readonly Recipe[],
  maximumExploredNodes = 1_000,
  serviceDate: ServiceDate = "2026-03-02" as ServiceDate,
): PlanningScope {
  const result = validatePlanningScope({
    serviceDate,
    entries,
    recipes: [...recipes].sort((left, right) => (left.id < right.id ? -1 : 1)),
    plannerVersion: EXACT_PLANNER_VERSION,
    searchBudget: { maximumExploredNodes },
  });
  if (result.kind === "invalid") throw new Error(JSON.stringify(result.issues));
  return result.planningScope;
}

export function createPriorCustomerMenu(
  entry: PlanningScopeEntry,
  recipes: readonly Recipe[],
  assignments: Partial<Record<MealType, readonly string[]>>,
  serviceDate: ServiceDate = "2026-03-01" as ServiceDate,
): CustomerMenu {
  const result = validateCustomerMenu(
    {
      serviceDate,
      subscriptionId: entry.subscription.id,
      customerId: entry.customer.id,
      plannedMeals: MEAL_TYPES.map((mealType) => ({
        mealType,
        recipeIds: assignments[mealType] ?? [],
      })),
    },
    {
      customer: entry.customer,
      templateDay: createTemplateDay(
        Object.fromEntries(
          MEAL_TYPES.map((mealType) => [mealType, assignments[mealType]?.length ?? 0]),
        ) as Partial<Record<MealType, number>>,
      ),
      recipes,
      priorCustomerMenu: null,
    },
  );
  if (result.kind === "invalid") throw new Error(JSON.stringify(result.issues));
  return result.customerMenu;
}
