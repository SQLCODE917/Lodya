import { type Customer, type CustomerId, isCustomerId, validateCustomer } from "./customer.js";
import {
  type MealType,
  MEAL_TYPES,
  type Recipe,
  type RecipeId,
  isRecipeId,
  validateRecipe,
} from "./recipe.js";
import { type MealRequirement, type TemplateDay, validatePlanTemplate } from "./plan-template.js";
import {
  type ServiceDate,
  type Subscription,
  type SubscriptionId,
  isSubscriptionId,
  previousServiceDate,
  validateServiceDate,
  validateSubscription,
} from "./subscription.js";

export const EXACT_PLANNER_VERSION = "lodya-exact-v1" as const;

export type SearchBudget = Readonly<{ maximumExploredNodes: number }>;

export type PlannedMeal = Readonly<{
  mealType: MealType;
  recipeIds: readonly RecipeId[];
}>;

export type CustomerMenu = Readonly<{
  serviceDate: ServiceDate;
  subscriptionId: SubscriptionId;
  customerId: CustomerId;
  plannedMeals: readonly PlannedMeal[];
}>;

export type KitchenDayPlan = Readonly<{
  serviceDate: ServiceDate;
  customerMenus: readonly CustomerMenu[];
}>;

export type PlanningScopeEntry = Readonly<{
  subscription: Subscription;
  customer: Customer;
  templateDayPosition: number;
  templateDay: TemplateDay;
  priorCustomerMenu: CustomerMenu | null;
}>;

export type PlanningScope = Readonly<{
  serviceDate: ServiceDate;
  entries: readonly PlanningScopeEntry[];
  recipes: readonly Recipe[];
  plannerVersion: typeof EXACT_PLANNER_VERSION;
  searchBudget: SearchBudget;
}>;

export type PlannedMealCandidate = Readonly<{
  mealType: string;
  recipeIds: readonly string[];
}>;

export type CustomerMenuCandidate = Readonly<{
  serviceDate: string;
  subscriptionId: string;
  customerId: string;
  plannedMeals: readonly PlannedMealCandidate[];
}>;

export type KitchenDayPlanCandidate = Readonly<{
  serviceDate: string;
  customerMenus: readonly CustomerMenuCandidate[];
}>;

export type PlanningScopeCandidate = Readonly<{
  serviceDate: string;
  entries: readonly Readonly<{
    subscription: Subscription;
    customer: Customer;
    templateDayPosition: number;
    templateDay: TemplateDay;
    priorCustomerMenu: CustomerMenuCandidate | CustomerMenu | null;
  }>[];
  recipes: readonly Recipe[];
  plannerVersion: string;
  searchBudget: Readonly<{ maximumExploredNodes: number }>;
}>;

export type PlanningValidationIssue = Readonly<{
  path: string;
  code:
    | "required"
    | "invalid_service_date"
    | "invalid_subscription_id"
    | "invalid_customer_id"
    | "invalid_recipe_id"
    | "invalid_meal_type"
    | "invalid_template_day_position"
    | "invalid_search_budget"
    | "unsupported_planner_version"
    | "duplicate"
    | "out_of_order"
    | "reference_mismatch"
    | "recipe_not_found"
    | "incorrect_recipe_count"
    | "meal_type_incompatible"
    | "customer_constraint_conflict"
    | "fixed_recipe_missing"
    | "within_meal_tag_conflict"
    | "between_day_tag_conflict";
  message: string;
}>;

export type SearchBudgetValidationResult =
  | Readonly<{ kind: "valid"; searchBudget: SearchBudget }>
  | Readonly<{ kind: "invalid"; issues: readonly PlanningValidationIssue[] }>;

export type CustomerMenuValidationContext = Readonly<{
  customer: Customer;
  templateDay: TemplateDay;
  recipes: readonly Recipe[];
  priorCustomerMenu: CustomerMenu | null;
  serviceDate?: ServiceDate;
  subscriptionId?: SubscriptionId;
}>;

export type CustomerMenuValidationResult =
  | Readonly<{ kind: "valid"; customerMenu: CustomerMenu }>
  | Readonly<{ kind: "invalid"; issues: readonly PlanningValidationIssue[] }>;

export type KitchenDayPlanValidationResult =
  | Readonly<{ kind: "valid"; kitchenDayPlan: KitchenDayPlan }>
  | Readonly<{ kind: "invalid"; issues: readonly PlanningValidationIssue[] }>;

export type PlanningScopeValidationResult =
  | Readonly<{ kind: "valid"; planningScope: PlanningScope }>
  | Readonly<{ kind: "invalid"; issues: readonly PlanningValidationIssue[] }>;

export function validateSearchBudget(
  candidate: Readonly<{ maximumExploredNodes: number }>,
): SearchBudgetValidationResult {
  if (!Number.isSafeInteger(candidate.maximumExploredNodes) || candidate.maximumExploredNodes < 0) {
    return invalid([
      issue(
        "/search_budget/maximum_explored_nodes",
        "invalid_search_budget",
        "The Search Budget must be a non-negative safe integer.",
      ),
    ]);
  }
  return Object.freeze({
    kind: "valid",
    searchBudget: Object.freeze({ maximumExploredNodes: candidate.maximumExploredNodes }),
  });
}

export function validatePlanningScope(
  candidate: PlanningScopeCandidate,
): PlanningScopeValidationResult {
  const issues: PlanningValidationIssue[] = [];
  const serviceDate = validateServiceDate(candidate.serviceDate);
  if (serviceDate.kind === "invalid") {
    issues.push(
      issue(
        "/service_date",
        "invalid_service_date",
        "Service Dates must be real calendar dates in YYYY-MM-DD format.",
      ),
    );
  }
  const searchBudget = validateSearchBudget(candidate.searchBudget);
  if (searchBudget.kind === "invalid") issues.push(...searchBudget.issues);
  if (candidate.plannerVersion !== EXACT_PLANNER_VERSION) {
    issues.push(
      issue(
        "/planner_version",
        "unsupported_planner_version",
        `Planner version must be "${EXACT_PLANNER_VERSION}".`,
      ),
    );
  }

  const recipes = validateScopeRecipes(candidate.recipes, issues);
  const recipeIds = new Set(recipes.map(({ id }) => id));
  const entries: PlanningScopeEntry[] = [];
  let previousSubscriptionId: string | null = null;
  for (const [entryIndex, entry] of candidate.entries.entries()) {
    const path = `/entries/${entryIndex}`;
    appendValidationIssues(issues, validateSubscription(entry.subscription), path, "/subscription");
    appendValidationIssues(issues, validateCustomer(entry.customer), path, "/customer");
    appendTemplateDayIssues(issues, entry.templateDay, `${path}/template_day`);
    if (!Number.isSafeInteger(entry.templateDayPosition) || entry.templateDayPosition < 0) {
      issues.push(
        issue(
          `${path}/template_day_position`,
          "invalid_template_day_position",
          "Template Day positions must be non-negative safe integers.",
        ),
      );
    }
    if (entry.subscription.customerId !== entry.customer.id) {
      issues.push(
        issue(
          `${path}/customer/id`,
          "reference_mismatch",
          "The Planning Scope Customer must match its Subscription.",
        ),
      );
    }
    if (previousSubscriptionId !== null && entry.subscription.id <= previousSubscriptionId) {
      issues.push(
        issue(
          `${path}/subscription/id`,
          entry.subscription.id === previousSubscriptionId ? "duplicate" : "out_of_order",
          "Planning Scope entries must use ascending unique Subscription identifiers.",
        ),
      );
    }
    previousSubscriptionId = entry.subscription.id;
    for (const [requirementIndex, requirement] of entry.templateDay.mealRequirements.entries()) {
      for (const [recipeIndex, recipeId] of requirement.fixedRecipeIds.entries()) {
        if (!recipeIds.has(recipeId)) {
          issues.push(
            issue(
              `${path}/template_day/meal_requirements/${requirementIndex}/fixed_recipe_ids/${recipeIndex}`,
              "recipe_not_found",
              `Recipe "${recipeId}" was not found in the Planning Scope.`,
            ),
          );
        }
      }
    }

    let priorCustomerMenu: CustomerMenu | null = null;
    if (entry.priorCustomerMenu !== null && serviceDate.kind === "valid") {
      const previousDate = previousServiceDate(serviceDate.serviceDate);
      const priorValidation = validatePriorCustomerMenu(entry.priorCustomerMenu, {
        customer: entry.customer,
        serviceDate: previousDate,
        recipes,
      });
      if (priorValidation.kind === "invalid") {
        issues.push(...prefixIssues(priorValidation.issues, `${path}/prior_customer_menu`));
      } else {
        priorCustomerMenu = priorValidation.customerMenu;
      }
    }
    entries.push(
      Object.freeze({
        subscription: entry.subscription,
        customer: entry.customer,
        templateDayPosition: entry.templateDayPosition,
        templateDay: entry.templateDay,
        priorCustomerMenu,
      }),
    );
  }

  if (issues.length > 0 || serviceDate.kind === "invalid" || searchBudget.kind === "invalid") {
    return invalid(issues);
  }
  return Object.freeze({
    kind: "valid",
    planningScope: Object.freeze({
      serviceDate: serviceDate.serviceDate,
      entries: Object.freeze(entries),
      recipes: Object.freeze(recipes),
      plannerVersion: EXACT_PLANNER_VERSION,
      searchBudget: searchBudget.searchBudget,
    }),
  });
}

export function validateCustomerMenu(
  candidate: CustomerMenuCandidate,
  context: CustomerMenuValidationContext,
): CustomerMenuValidationResult {
  const structural = validateMenuStructure(candidate, {
    expectedCustomerId: context.customer.id,
    recipes: context.recipes,
    ...(context.serviceDate === undefined ? {} : { expectedServiceDate: context.serviceDate }),
    ...(context.subscriptionId === undefined
      ? {}
      : { expectedSubscriptionId: context.subscriptionId }),
  });
  if (structural.kind === "invalid") return structural;

  const customerMenu = structural.customerMenu;
  const issues: PlanningValidationIssue[] = [];
  const recipesById = new Map(context.recipes.map((recipe) => [recipe.id, recipe]));
  const customerConstraints = new Set(
    context.customer.constraints.map(({ constraintTag }) => constraintTag),
  );
  const assignedAcrossMenu = new Set<RecipeId>();

  for (const [mealIndex, plannedMeal] of customerMenu.plannedMeals.entries()) {
    const requirement = context.templateDay.mealRequirements[mealIndex] as MealRequirement;
    const mealPath = `/planned_meals/${mealIndex}`;
    if (plannedMeal.recipeIds.length !== requirement.requiredRecipeCount) {
      issues.push(
        issue(
          `${mealPath}/recipe_ids`,
          "incorrect_recipe_count",
          `Planned Meal "${plannedMeal.mealType}" requires exactly ${requirement.requiredRecipeCount} Recipes.`,
        ),
      );
    }
    for (const fixedRecipeId of requirement.fixedRecipeIds) {
      if (!plannedMeal.recipeIds.includes(fixedRecipeId)) {
        issues.push(
          issue(
            `${mealPath}/recipe_ids`,
            "fixed_recipe_missing",
            `Fixed Recipe "${fixedRecipeId}" must remain assigned.`,
          ),
        );
      }
    }

    const withinMealTags = new Set<string>();
    const priorBetweenDayTags = priorTagsForMeal(
      context.priorCustomerMenu,
      plannedMeal.mealType,
      recipesById,
    );
    for (const [recipeIndex, recipeId] of plannedMeal.recipeIds.entries()) {
      const recipe = recipesById.get(recipeId);
      if (recipe === undefined) continue;
      const recipePath = `${mealPath}/recipe_ids/${recipeIndex}`;
      if (!recipe.mealTypes.includes(plannedMeal.mealType)) {
        issues.push(
          issue(
            recipePath,
            "meal_type_incompatible",
            `Recipe "${recipeId}" does not allow Meal Type "${plannedMeal.mealType}".`,
          ),
        );
      }
      const constraintTag = recipe.customerConstraintTags.find((tag) =>
        customerConstraints.has(tag),
      );
      if (constraintTag !== undefined) {
        issues.push(
          issue(
            recipePath,
            "customer_constraint_conflict",
            `Recipe "${recipeId}" conflicts with Customer Constraint Tag "${constraintTag}".`,
          ),
        );
      }
      const withinConflict = recipe.withinMealTags.find((tag) => withinMealTags.has(tag));
      if (withinConflict !== undefined) {
        issues.push(
          issue(
            recipePath,
            "within_meal_tag_conflict",
            `Within-Meal Tag "${withinConflict}" cannot repeat in one Planned Meal.`,
          ),
        );
      }
      for (const tag of recipe.withinMealTags) withinMealTags.add(tag);
      const betweenConflict = recipe.betweenDayTags.find((tag) => priorBetweenDayTags.has(tag));
      if (betweenConflict !== undefined) {
        issues.push(
          issue(
            recipePath,
            "between_day_tag_conflict",
            `Between-Day Tag "${betweenConflict}" cannot repeat on consecutive Service Dates for one Meal Type.`,
          ),
        );
      }
      if (assignedAcrossMenu.has(recipeId)) {
        issues.push(
          issue(
            recipePath,
            "duplicate",
            "A Customer Menu can assign each Recipe identifier only once.",
          ),
        );
      }
      assignedAcrossMenu.add(recipeId);
    }
  }

  return issues.length === 0 ? structural : invalid(issues);
}

export const validateCustomerMenuHardConstraints = validateCustomerMenu;

export function validateKitchenDayPlan(
  candidate: KitchenDayPlanCandidate,
  planningScope: PlanningScope,
): KitchenDayPlanValidationResult {
  const issues: PlanningValidationIssue[] = [];
  if (candidate.serviceDate !== planningScope.serviceDate) {
    issues.push(
      issue(
        "/service_date",
        "reference_mismatch",
        "The Kitchen Day Plan Service Date must match its Planning Scope.",
      ),
    );
  }
  if (candidate.customerMenus.length !== planningScope.entries.length) {
    issues.push(
      issue(
        "/customer_menus",
        "required",
        "The Kitchen Day Plan must contain one Customer Menu per Planning Scope entry.",
      ),
    );
  }
  const customerMenus: CustomerMenu[] = [];
  for (const [index, customerMenu] of candidate.customerMenus.entries()) {
    const entry = planningScope.entries[index];
    if (entry === undefined) continue;
    const validation = validateCustomerMenu(customerMenu, {
      customer: entry.customer,
      templateDay: entry.templateDay,
      recipes: planningScope.recipes,
      priorCustomerMenu: entry.priorCustomerMenu,
      serviceDate: planningScope.serviceDate,
      subscriptionId: entry.subscription.id,
    });
    if (validation.kind === "invalid") {
      issues.push(...prefixIssues(validation.issues, `/customer_menus/${index}`));
    } else {
      customerMenus.push(validation.customerMenu);
    }
  }
  if (issues.length > 0) return invalid(issues);
  return Object.freeze({
    kind: "valid",
    kitchenDayPlan: Object.freeze({
      serviceDate: planningScope.serviceDate,
      customerMenus: Object.freeze(customerMenus),
    }),
  });
}

export function countDailyDishes(kitchenDayPlan: KitchenDayPlan): number {
  const recipeIds = new Set<RecipeId>();
  for (const customerMenu of kitchenDayPlan.customerMenus) {
    for (const plannedMeal of customerMenu.plannedMeals) {
      for (const recipeId of plannedMeal.recipeIds) recipeIds.add(recipeId);
    }
  }
  return recipeIds.size;
}

type MenuStructureContext = Readonly<{
  expectedCustomerId: CustomerId;
  expectedServiceDate?: ServiceDate | null;
  expectedSubscriptionId?: SubscriptionId;
  recipes: readonly Recipe[];
}>;

export function validatePriorCustomerMenu(
  candidate: CustomerMenuCandidate,
  context: Readonly<{
    customer: Customer;
    serviceDate: ServiceDate | null;
    recipes: readonly Recipe[];
  }>,
): CustomerMenuValidationResult {
  if (context.serviceDate === null) {
    return invalid([
      issue(
        "/service_date",
        "reference_mismatch",
        "The earliest supported Service Date cannot have a prior Customer Menu.",
      ),
    ]);
  }
  const structural = validateMenuStructure(candidate, {
    expectedCustomerId: context.customer.id,
    expectedServiceDate: context.serviceDate,
    recipes: context.recipes,
  });
  if (structural.kind === "invalid") return structural;
  const issues: PlanningValidationIssue[] = [];
  const recipesById = new Map(context.recipes.map((recipe) => [recipe.id, recipe]));
  const customerConstraints = new Set(
    context.customer.constraints.map(({ constraintTag }) => constraintTag),
  );
  for (const [mealIndex, meal] of structural.customerMenu.plannedMeals.entries()) {
    const tags = new Set<string>();
    for (const [recipeIndex, recipeId] of meal.recipeIds.entries()) {
      const recipe = recipesById.get(recipeId);
      if (recipe === undefined) continue;
      const path = `/planned_meals/${mealIndex}/recipe_ids/${recipeIndex}`;
      if (!recipe.mealTypes.includes(meal.mealType)) {
        issues.push(
          issue(
            path,
            "meal_type_incompatible",
            `Recipe "${recipeId}" does not allow Meal Type "${meal.mealType}".`,
          ),
        );
      }
      const constraint = recipe.customerConstraintTags.find((tag) => customerConstraints.has(tag));
      if (constraint !== undefined) {
        issues.push(
          issue(
            path,
            "customer_constraint_conflict",
            `Recipe "${recipeId}" conflicts with Customer Constraint Tag "${constraint}".`,
          ),
        );
      }
      const conflict = recipe.withinMealTags.find((tag) => tags.has(tag));
      if (conflict !== undefined) {
        issues.push(
          issue(
            path,
            "within_meal_tag_conflict",
            `Within-Meal Tag "${conflict}" cannot repeat in one Planned Meal.`,
          ),
        );
      }
      for (const tag of recipe.withinMealTags) tags.add(tag);
    }
  }
  return issues.length === 0 ? structural : invalid(issues);
}

function validateMenuStructure(
  candidate: CustomerMenuCandidate,
  context: MenuStructureContext,
): CustomerMenuValidationResult {
  const issues: PlanningValidationIssue[] = [];
  const serviceDateValidation = validateServiceDate(candidate.serviceDate);
  if (serviceDateValidation.kind === "invalid") {
    issues.push(
      issue(
        "/service_date",
        "invalid_service_date",
        "Service Dates must be real calendar dates in YYYY-MM-DD format.",
      ),
    );
  } else if (
    context.expectedServiceDate !== undefined &&
    candidate.serviceDate !== context.expectedServiceDate
  ) {
    issues.push(
      issue(
        "/service_date",
        "reference_mismatch",
        "The Customer Menu Service Date does not match its planning date.",
      ),
    );
  }
  if (!isSubscriptionId(candidate.subscriptionId)) {
    issues.push(
      issue(
        "/subscription_id",
        "invalid_subscription_id",
        "Subscription references must be canonical lowercase UUID v4 values.",
      ),
    );
  } else if (
    context.expectedSubscriptionId !== undefined &&
    candidate.subscriptionId !== context.expectedSubscriptionId
  ) {
    issues.push(
      issue(
        "/subscription_id",
        "reference_mismatch",
        "The Customer Menu Subscription does not match its Planning Scope entry.",
      ),
    );
  }
  if (!isCustomerId(candidate.customerId)) {
    issues.push(
      issue(
        "/customer_id",
        "invalid_customer_id",
        "Customer references must be canonical lowercase UUID v4 values.",
      ),
    );
  } else if (candidate.customerId !== context.expectedCustomerId) {
    issues.push(
      issue(
        "/customer_id",
        "reference_mismatch",
        "The Customer Menu Customer does not match its Planning Scope entry.",
      ),
    );
  }
  if (candidate.plannedMeals.length !== MEAL_TYPES.length) {
    issues.push(
      issue(
        "/planned_meals",
        "required",
        "A Customer Menu must contain all five Meal Types in canonical order.",
      ),
    );
  }

  const recipesById = new Map(context.recipes.map((recipe) => [recipe.id, recipe]));
  const assigned = new Set<string>();
  const plannedMeals: PlannedMeal[] = [];
  for (const [mealIndex, plannedMeal] of candidate.plannedMeals.entries()) {
    const path = `/planned_meals/${mealIndex}`;
    const expectedMealType = MEAL_TYPES[mealIndex];
    if (expectedMealType === undefined || plannedMeal.mealType !== expectedMealType) {
      issues.push(
        issue(
          `${path}/meal_type`,
          "invalid_meal_type",
          "Planned Meals must use all five Meal Types in canonical order.",
        ),
      );
    }
    let previousRecipeId: string | null = null;
    const recipeIds: RecipeId[] = [];
    for (const [recipeIndex, recipeId] of plannedMeal.recipeIds.entries()) {
      const recipePath = `${path}/recipe_ids/${recipeIndex}`;
      if (!isRecipeId(recipeId)) {
        issues.push(
          issue(
            recipePath,
            "invalid_recipe_id",
            "Recipe references must be canonical lowercase UUID v4 values.",
          ),
        );
      } else {
        recipeIds.push(recipeId);
        if (!recipesById.has(recipeId)) {
          issues.push(issue(recipePath, "recipe_not_found", `Recipe "${recipeId}" was not found.`));
        }
      }
      if (previousRecipeId !== null && recipeId <= previousRecipeId) {
        issues.push(
          issue(
            recipePath,
            recipeId === previousRecipeId ? "duplicate" : "out_of_order",
            "Planned Meal Recipe identifiers must be unique and ascending.",
          ),
        );
      }
      if (assigned.has(recipeId)) {
        issues.push(
          issue(
            recipePath,
            "duplicate",
            "A Customer Menu can assign each Recipe identifier only once.",
          ),
        );
      }
      previousRecipeId = recipeId;
      assigned.add(recipeId);
    }
    plannedMeals.push(
      Object.freeze({
        mealType: plannedMeal.mealType as MealType,
        recipeIds: Object.freeze(recipeIds),
      }),
    );
  }
  if (issues.length > 0) return invalid(issues);
  return Object.freeze({
    kind: "valid",
    customerMenu: Object.freeze({
      serviceDate: candidate.serviceDate as ServiceDate,
      subscriptionId: candidate.subscriptionId as SubscriptionId,
      customerId: candidate.customerId as CustomerId,
      plannedMeals: Object.freeze(plannedMeals),
    }),
  });
}

function validateScopeRecipes(
  source: readonly Recipe[],
  issues: PlanningValidationIssue[],
): Recipe[] {
  const recipes: Recipe[] = [];
  let previousRecipeId: string | null = null;
  for (const [index, recipe] of source.entries()) {
    appendValidationIssues(issues, validateRecipe(recipe), `/recipes/${index}`, "");
    if (previousRecipeId !== null && recipe.id <= previousRecipeId) {
      issues.push(
        issue(
          `/recipes/${index}/id`,
          recipe.id === previousRecipeId ? "duplicate" : "out_of_order",
          "Planning Scope Recipes must use ascending unique identifiers.",
        ),
      );
    }
    previousRecipeId = recipe.id;
    recipes.push(recipe);
  }
  return recipes;
}

function appendTemplateDayIssues(
  issues: PlanningValidationIssue[],
  templateDay: TemplateDay,
  prefix: string,
): void {
  const result = validatePlanTemplate({
    id: "00000000-0000-4000-8000-000000000000",
    name: "Planning Scope",
    templateDays: [templateDay],
  });
  if (result.kind === "valid") return;
  for (const value of result.issues) {
    issues.push(
      issue(
        `${prefix}${value.path.replace(/^\/template_days\/0/, "")}`,
        value.code === "invalid_recipe_id" ? "invalid_recipe_id" : "required",
        value.message,
      ),
    );
  }
}

function appendValidationIssues(
  issues: PlanningValidationIssue[],
  result:
    | ReturnType<typeof validateRecipe>
    | ReturnType<typeof validateCustomer>
    | ReturnType<typeof validateSubscription>,
  prefix: string,
  segment: string,
): void {
  if (result.kind === "valid") return;
  for (const value of result.issues) {
    issues.push(
      issue(`${prefix}${segment}${value.path}`, normalizeCode(value.code), value.message),
    );
  }
}

function normalizeCode(code: string): PlanningValidationIssue["code"] {
  if (code === "invalid_recipe_id") return "invalid_recipe_id";
  if (code === "invalid_customer_id") return "invalid_customer_id";
  if (code === "invalid_subscription_id") return "invalid_subscription_id";
  if (code === "duplicate") return "duplicate";
  return "required";
}

function priorTagsForMeal(
  priorCustomerMenu: CustomerMenu | null,
  mealType: MealType,
  recipesById: ReadonlyMap<RecipeId, Recipe>,
): ReadonlySet<string> {
  const tags = new Set<string>();
  const priorMeal = priorCustomerMenu?.plannedMeals.find((meal) => meal.mealType === mealType);
  for (const recipeId of priorMeal?.recipeIds ?? []) {
    const recipe = recipesById.get(recipeId);
    for (const tag of recipe?.betweenDayTags ?? []) tags.add(tag);
  }
  return tags;
}

function prefixIssues(
  issues: readonly PlanningValidationIssue[],
  prefix: string,
): PlanningValidationIssue[] {
  return issues.map((value) => issue(`${prefix}${value.path}`, value.code, value.message));
}

function issue(
  path: string,
  code: PlanningValidationIssue["code"],
  message: string,
): PlanningValidationIssue {
  return Object.freeze({ path, code, message });
}

function invalid(
  issues: PlanningValidationIssue[],
): Readonly<{ kind: "invalid"; issues: readonly PlanningValidationIssue[] }> {
  return Object.freeze({ kind: "invalid", issues: Object.freeze(issues) });
}
