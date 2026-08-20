import { type CustomerId, isCustomerId } from "./customer.js";
import {
  type CustomerMenu,
  type CustomerMenuCandidate,
  EXACT_PLANNER_VERSION,
  type KitchenDayPlan,
  type KitchenDayPlanCandidate,
  type PlannedMeal,
} from "./kitchen-day-planning.js";
import { isRecipeId, MEAL_TYPES, type MealType, type RecipeId } from "./recipe.js";
import {
  isSubscriptionId,
  type ServiceDate,
  type SubscriptionId,
  validateServiceDate,
} from "./subscription.js";

declare const planRevisionIdBrand: unique symbol;
export type PlanRevisionId = string & { readonly [planRevisionIdBrand]: true };
export type PlanRevisionSource = "planner" | "manual";

export type DishRequirement = Readonly<{
  recipeId: RecipeId;
  quantity: number;
}>;

export type PlanRevision = Readonly<{
  id: PlanRevisionId;
  serviceDate: ServiceDate;
  revisionNumber: number;
  reason: string;
  source: PlanRevisionSource;
  plannerVersion: typeof EXACT_PLANNER_VERSION | null;
  dailyDishCount: number;
  optimalDailyDishCount: number | null;
  kitchenDayPlan: KitchenDayPlan;
  dishRequirements: readonly DishRequirement[];
}>;

export type StoredPlan = Readonly<{
  serviceDate: ServiceDate;
  currentRevisionId: PlanRevisionId;
  currentRevision: PlanRevision;
}>;

export type DishRequirementCandidate = Readonly<{ recipeId: string; quantity: number }>;
export type PlanRevisionCandidate = Readonly<{
  id: string;
  serviceDate: string;
  revisionNumber: number;
  reason: string;
  source: string;
  plannerVersion: string | null;
  dailyDishCount: number;
  optimalDailyDishCount: number | null;
  kitchenDayPlan: KitchenDayPlanCandidate;
  dishRequirements: readonly DishRequirementCandidate[];
}>;
export type StoredPlanCandidate = Readonly<{
  serviceDate: string;
  currentRevisionId: string;
  currentRevision: PlanRevisionCandidate;
}>;

export type KitchenPlanValidationIssue = Readonly<{
  path: string;
  code:
    | "required"
    | "invalid_plan_revision_id"
    | "invalid_service_date"
    | "invalid_revision_number"
    | "invalid_source"
    | "invalid_customer_id"
    | "invalid_subscription_id"
    | "invalid_recipe_id"
    | "invalid_meal_type"
    | "invalid_quantity"
    | "invalid_daily_dish_count"
    | "unsupported_planner_version"
    | "manual_optimality_claim"
    | "planner_metadata_mismatch"
    | "duplicate"
    | "out_of_order"
    | "reference_mismatch"
    | "dish_requirements_mismatch";
  message: string;
}>;

export type PlanRevisionValidationResult =
  | Readonly<{ kind: "valid"; planRevision: PlanRevision }>
  | Readonly<{ kind: "invalid"; issues: readonly KitchenPlanValidationIssue[] }>;

export type StoredPlanValidationResult =
  | Readonly<{ kind: "valid"; storedPlan: StoredPlan }>
  | Readonly<{ kind: "invalid"; issues: readonly KitchenPlanValidationIssue[] }>;

export function isPlanRevisionId(value: unknown): value is PlanRevisionId {
  return (
    typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(value)
  );
}

export function deriveDishRequirements(
  kitchenDayPlan: KitchenDayPlan | KitchenDayPlanCandidate,
): readonly DishRequirement[] {
  const quantities = new Map<RecipeId, number>();
  for (const customerMenu of kitchenDayPlan.customerMenus) {
    for (const plannedMeal of customerMenu.plannedMeals) {
      for (const recipeId of plannedMeal.recipeIds) {
        if (!isRecipeId(recipeId)) continue;
        quantities.set(recipeId, (quantities.get(recipeId) ?? 0) + 1);
      }
    }
  }
  return Object.freeze(
    [...quantities]
      .sort(([left], [right]) => compareText(left, right))
      .map(([recipeId, quantity]) => Object.freeze({ recipeId, quantity })),
  );
}

export function validatePlanRevision(
  candidate: PlanRevisionCandidate,
): PlanRevisionValidationResult {
  const issues: KitchenPlanValidationIssue[] = [];
  if (!isPlanRevisionId(candidate.id)) {
    issues.push(
      issue(
        "/id",
        "invalid_plan_revision_id",
        "Plan Revision identifiers must be canonical lowercase UUID v4 values.",
      ),
    );
  }
  const date = validateServiceDate(candidate.serviceDate);
  if (date.kind === "invalid") {
    issues.push(
      issue(
        "/service_date",
        "invalid_service_date",
        "Service Dates must be real calendar dates in YYYY-MM-DD format.",
      ),
    );
  }
  if (!Number.isSafeInteger(candidate.revisionNumber) || candidate.revisionNumber < 1) {
    issues.push(
      issue(
        "/revision_number",
        "invalid_revision_number",
        "Plan Revision numbers must be positive safe integers.",
      ),
    );
  }
  if (
    typeof candidate.reason !== "string" ||
    candidate.reason.trim().length === 0 ||
    candidate.reason !== candidate.reason.trim()
  ) {
    issues.push(
      issue(
        "/reason",
        "required",
        "Plan Revision reasons must be non-empty and contain no surrounding whitespace.",
      ),
    );
  }
  if (candidate.source !== "planner" && candidate.source !== "manual") {
    issues.push(
      issue("/source", "invalid_source", 'Plan Revision source must be "planner" or "manual".'),
    );
  } else if (candidate.source === "planner") {
    if (candidate.plannerVersion !== EXACT_PLANNER_VERSION) {
      issues.push(
        issue(
          "/planner_version",
          "unsupported_planner_version",
          `Planner version must be "${EXACT_PLANNER_VERSION}".`,
        ),
      );
    }
    if (candidate.reason !== `Generated by ${EXACT_PLANNER_VERSION}.`) {
      issues.push(
        issue(
          "/reason",
          "planner_metadata_mismatch",
          "Planner revisions must use the canonical generation reason.",
        ),
      );
    }
    if (candidate.optimalDailyDishCount !== candidate.dailyDishCount) {
      issues.push(
        issue(
          "/optimal_daily_dish_count",
          "planner_metadata_mismatch",
          "A Planner revision optimal count must equal its Daily Dish Count.",
        ),
      );
    }
  } else {
    if (candidate.plannerVersion !== null) {
      issues.push(
        issue(
          "/planner_version",
          "manual_optimality_claim",
          "A manual Plan Revision cannot contain a Planner version.",
        ),
      );
    }
    if (candidate.optimalDailyDishCount !== null) {
      issues.push(
        issue(
          "/optimal_daily_dish_count",
          "manual_optimality_claim",
          "A manual Plan Revision cannot contain an optimal Daily Dish Count.",
        ),
      );
    }
  }

  const plan = validateKitchenDayPlanStructure(candidate.kitchenDayPlan);
  if (plan.kind === "invalid") {
    issues.push(...prefixIssues(plan.issues, "/kitchen_day_plan"));
  } else if (date.kind === "valid" && plan.kitchenDayPlan.serviceDate !== date.serviceDate) {
    issues.push(
      issue(
        "/kitchen_day_plan/service_date",
        "reference_mismatch",
        "The Kitchen Day Plan Service Date must match its Plan Revision.",
      ),
    );
  }

  if (!Number.isSafeInteger(candidate.dailyDishCount) || candidate.dailyDishCount < 0) {
    issues.push(
      issue(
        "/daily_dish_count",
        "invalid_daily_dish_count",
        "Daily Dish Count must be a non-negative safe integer.",
      ),
    );
  }
  const dishRequirements = validateDishRequirements(candidate.dishRequirements, issues);
  if (candidate.dailyDishCount !== dishRequirements.length) {
    issues.push(
      issue(
        "/daily_dish_count",
        "dish_requirements_mismatch",
        "Daily Dish Count must equal the number of Dish Requirements.",
      ),
    );
  }
  if (plan.kind === "valid") {
    const derived = deriveDishRequirements(plan.kitchenDayPlan);
    if (!sameDishRequirements(derived, dishRequirements)) {
      issues.push(
        issue(
          "/dish_requirements",
          "dish_requirements_mismatch",
          "Dish Requirements must equal the Recipe assignment quantities.",
        ),
      );
    }
  }

  if (issues.length > 0 || date.kind === "invalid" || plan.kind === "invalid") {
    return invalid(issues);
  }
  return Object.freeze({
    kind: "valid",
    planRevision: Object.freeze({
      id: candidate.id as PlanRevisionId,
      serviceDate: date.serviceDate,
      revisionNumber: candidate.revisionNumber,
      reason: candidate.reason,
      source: candidate.source as PlanRevisionSource,
      plannerVersion:
        candidate.source === "planner"
          ? (candidate.plannerVersion as typeof EXACT_PLANNER_VERSION)
          : null,
      dailyDishCount: candidate.dailyDishCount,
      optimalDailyDishCount: candidate.optimalDailyDishCount,
      kitchenDayPlan: plan.kitchenDayPlan,
      dishRequirements,
    }),
  });
}

export function validateStoredPlan(candidate: StoredPlanCandidate): StoredPlanValidationResult {
  const issues: KitchenPlanValidationIssue[] = [];
  const date = validateServiceDate(candidate.serviceDate);
  if (date.kind === "invalid") {
    issues.push(
      issue(
        "/service_date",
        "invalid_service_date",
        "Service Dates must be real calendar dates in YYYY-MM-DD format.",
      ),
    );
  }
  if (!isPlanRevisionId(candidate.currentRevisionId)) {
    issues.push(
      issue(
        "/current_revision_id",
        "invalid_plan_revision_id",
        "Plan Revision identifiers must be canonical lowercase UUID v4 values.",
      ),
    );
  }
  const revision = validatePlanRevision(candidate.currentRevision);
  if (revision.kind === "invalid") {
    issues.push(...prefixIssues(revision.issues, "/current_revision"));
  } else {
    if (candidate.currentRevisionId !== revision.planRevision.id) {
      issues.push(
        issue(
          "/current_revision_id",
          "reference_mismatch",
          "The Stored Plan current revision identifier must match its current Plan Revision.",
        ),
      );
    }
    if (date.kind === "valid" && date.serviceDate !== revision.planRevision.serviceDate) {
      issues.push(
        issue(
          "/current_revision/service_date",
          "reference_mismatch",
          "The current Plan Revision Service Date must match its Stored Plan.",
        ),
      );
    }
  }
  if (issues.length > 0 || date.kind === "invalid" || revision.kind === "invalid") {
    return invalid(issues);
  }
  return Object.freeze({
    kind: "valid",
    storedPlan: Object.freeze({
      serviceDate: date.serviceDate,
      currentRevisionId: revision.planRevision.id,
      currentRevision: revision.planRevision,
    }),
  });
}

export function validateKitchenDayPlanStructure(
  candidate: KitchenDayPlanCandidate,
):
  | Readonly<{ kind: "valid"; kitchenDayPlan: KitchenDayPlan }>
  | Readonly<{ kind: "invalid"; issues: readonly KitchenPlanValidationIssue[] }> {
  const issues: KitchenPlanValidationIssue[] = [];
  const date = validateServiceDate(candidate.serviceDate);
  if (date.kind === "invalid") {
    issues.push(
      issue(
        "/service_date",
        "invalid_service_date",
        "Service Dates must be real calendar dates in YYYY-MM-DD format.",
      ),
    );
  }
  const customerMenus: CustomerMenu[] = [];
  let previousSubscriptionId: string | null = null;
  const customerIds = new Set<string>();
  for (const [menuIndex, menu] of candidate.customerMenus.entries()) {
    const path = `/customer_menus/${menuIndex}`;
    const menuDate = validateServiceDate(menu.serviceDate);
    if (menuDate.kind === "invalid") {
      issues.push(
        issue(
          `${path}/service_date`,
          "invalid_service_date",
          "Service Dates must be real calendar dates in YYYY-MM-DD format.",
        ),
      );
    } else if (date.kind === "valid" && menuDate.serviceDate !== date.serviceDate) {
      issues.push(
        issue(
          `${path}/service_date`,
          "reference_mismatch",
          "The Customer Menu Service Date must match its Kitchen Day Plan.",
        ),
      );
    }
    if (!isSubscriptionId(menu.subscriptionId)) {
      issues.push(
        issue(
          `${path}/subscription_id`,
          "invalid_subscription_id",
          "Subscription references must be canonical lowercase UUID v4 values.",
        ),
      );
    } else if (previousSubscriptionId !== null && menu.subscriptionId <= previousSubscriptionId) {
      issues.push(
        issue(
          `${path}/subscription_id`,
          menu.subscriptionId === previousSubscriptionId ? "duplicate" : "out_of_order",
          "Customer Menus must use ascending unique Subscription identifiers.",
        ),
      );
    }
    previousSubscriptionId = menu.subscriptionId;
    if (!isCustomerId(menu.customerId)) {
      issues.push(
        issue(
          `${path}/customer_id`,
          "invalid_customer_id",
          "Customer references must be canonical lowercase UUID v4 values.",
        ),
      );
    } else if (customerIds.has(menu.customerId)) {
      issues.push(
        issue(
          `${path}/customer_id`,
          "duplicate",
          "A Kitchen Day Plan can contain one Customer Menu per Customer.",
        ),
      );
    }
    customerIds.add(menu.customerId);
    const plannedMeals = validatePlannedMeals(menu, path, issues);
    customerMenus.push(
      Object.freeze({
        serviceDate: menu.serviceDate as ServiceDate,
        subscriptionId: menu.subscriptionId as SubscriptionId,
        customerId: menu.customerId as CustomerId,
        plannedMeals: Object.freeze(plannedMeals),
      }),
    );
  }
  if (issues.length > 0 || date.kind === "invalid") return invalid(issues);
  return Object.freeze({
    kind: "valid",
    kitchenDayPlan: Object.freeze({
      serviceDate: date.serviceDate,
      customerMenus: Object.freeze(customerMenus),
    }),
  });
}

function validatePlannedMeals(
  menu: CustomerMenuCandidate,
  menuPath: string,
  issues: KitchenPlanValidationIssue[],
): PlannedMeal[] {
  if (menu.plannedMeals.length !== MEAL_TYPES.length) {
    issues.push(
      issue(
        `${menuPath}/planned_meals`,
        "required",
        "A Customer Menu must contain all five Meal Types in canonical order.",
      ),
    );
  }
  const assigned = new Set<string>();
  return menu.plannedMeals.map((meal, mealIndex) => {
    const path = `${menuPath}/planned_meals/${mealIndex}`;
    if (meal.mealType !== MEAL_TYPES[mealIndex]) {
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
    for (const [recipeIndex, recipeId] of meal.recipeIds.entries()) {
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
    return Object.freeze({
      mealType: meal.mealType as MealType,
      recipeIds: Object.freeze(recipeIds),
    });
  });
}

function validateDishRequirements(
  candidates: readonly DishRequirementCandidate[],
  issues: KitchenPlanValidationIssue[],
): readonly DishRequirement[] {
  const values: DishRequirement[] = [];
  let previousRecipeId: string | null = null;
  for (const [index, candidate] of candidates.entries()) {
    const path = `/dish_requirements/${index}`;
    if (!isRecipeId(candidate.recipeId)) {
      issues.push(
        issue(
          `${path}/recipe_id`,
          "invalid_recipe_id",
          "Recipe references must be canonical lowercase UUID v4 values.",
        ),
      );
    }
    if (previousRecipeId !== null && candidate.recipeId <= previousRecipeId) {
      issues.push(
        issue(
          `${path}/recipe_id`,
          candidate.recipeId === previousRecipeId ? "duplicate" : "out_of_order",
          "Dish Requirements must use ascending unique Recipe identifiers.",
        ),
      );
    }
    if (!Number.isSafeInteger(candidate.quantity) || candidate.quantity < 1) {
      issues.push(
        issue(
          `${path}/quantity`,
          "invalid_quantity",
          "Dish Requirement quantities must be positive safe integers.",
        ),
      );
    }
    previousRecipeId = candidate.recipeId;
    if (isRecipeId(candidate.recipeId)) {
      values.push(Object.freeze({ recipeId: candidate.recipeId, quantity: candidate.quantity }));
    }
  }
  return Object.freeze(values);
}

function sameDishRequirements(
  left: readonly DishRequirement[],
  right: readonly DishRequirement[],
): boolean {
  return (
    left.length === right.length &&
    left.every(
      (value, index) =>
        value.recipeId === right[index]?.recipeId && value.quantity === right[index]?.quantity,
    )
  );
}

function prefixIssues(
  issues: readonly KitchenPlanValidationIssue[],
  prefix: string,
): KitchenPlanValidationIssue[] {
  return issues.map((value) => issue(`${prefix}${value.path}`, value.code, value.message));
}

function issue(
  path: string,
  code: KitchenPlanValidationIssue["code"],
  message: string,
): KitchenPlanValidationIssue {
  return Object.freeze({ path, code, message });
}

function invalid(
  issues: KitchenPlanValidationIssue[],
): Readonly<{ kind: "invalid"; issues: readonly KitchenPlanValidationIssue[] }> {
  return Object.freeze({ kind: "invalid", issues: Object.freeze(issues) });
}

function compareText(left: string, right: string): number {
  if (left < right) return -1;
  if (left > right) return 1;
  return 0;
}
