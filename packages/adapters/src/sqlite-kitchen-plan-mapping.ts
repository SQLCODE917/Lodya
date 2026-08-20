import {
  type PlanRevision,
  type StoredPlan,
  validatePlanRevision,
  validateStoredPlan,
} from "@lodya/domain";

export type SqlitePlanRevisionRow = Readonly<{
  id: unknown;
  serviceDate: unknown;
  revisionNumber: unknown;
  reason: unknown;
  source: unknown;
  plannerVersion: unknown;
  dailyDishCount: unknown;
  optimalDailyDishCount: unknown;
}>;
export type SqliteStoredPlanRow = Readonly<{
  serviceDate: unknown;
  currentRevisionId: unknown;
}>;
export type SqlitePlanRevisionMenuRow = Readonly<{
  revisionId: unknown;
  position: unknown;
  subscriptionId: unknown;
  customerId: unknown;
}>;
export type SqlitePlanRevisionMealRow = Readonly<{
  revisionId: unknown;
  menuPosition: unknown;
  position: unknown;
  mealType: unknown;
}>;
export type SqlitePlanRevisionAssignmentRow = Readonly<{
  revisionId: unknown;
  menuPosition: unknown;
  mealPosition: unknown;
  position: unknown;
  recipeId: unknown;
}>;
export type SqlitePlanRevisionDishRequirementRow = Readonly<{
  revisionId: unknown;
  position: unknown;
  recipeId: unknown;
  quantity: unknown;
}>;

export type PlanRevisionRows = Readonly<{
  revision: Readonly<{
    id: string;
    serviceDate: string;
    revisionNumber: number;
    reason: string;
    source: string;
    plannerVersion: string | null;
    dailyDishCount: number;
    optimalDailyDishCount: number | null;
  }>;
  menus: readonly Readonly<{
    revisionId: string;
    position: number;
    subscriptionId: string;
    customerId: string;
  }>[];
  meals: readonly Readonly<{
    revisionId: string;
    menuPosition: number;
    position: number;
    mealType: string;
  }>[];
  assignments: readonly Readonly<{
    revisionId: string;
    menuPosition: number;
    mealPosition: number;
    position: number;
    recipeId: string;
  }>[];
  dishRequirements: readonly Readonly<{
    revisionId: string;
    position: number;
    recipeId: string;
    quantity: number;
  }>[];
}>;

type StoredIssue = Readonly<{ path: string; code: string; message: string }>;

export class KitchenPlanMappingError extends Error {
  readonly code = "KITCHEN_PLAN_ROW_INVALID";

  constructor(
    readonly serviceDate: string,
    readonly planRevisionId: string,
    readonly issues: readonly StoredIssue[],
  ) {
    const first = issues[0];
    super(
      first === undefined
        ? `Stored Plan Revision "${planRevisionId}" is invalid.`
        : `Stored Plan Revision "${planRevisionId}" for "${serviceDate}" is invalid: ${first.code} at ${first.path}.`,
    );
    this.name = "KitchenPlanMappingError";
  }
}

export function mapPlanRevisionToRows(planRevision: PlanRevision): PlanRevisionRows {
  const validation = validatePlanRevision(planRevision);
  if (validation.kind === "invalid") {
    throw new KitchenPlanMappingError(planRevision.serviceDate, planRevision.id, validation.issues);
  }
  const menus: PlanRevisionRows["menus"][number][] = [];
  const meals: PlanRevisionRows["meals"][number][] = [];
  const assignments: PlanRevisionRows["assignments"][number][] = [];
  for (const [menuPosition, menu] of planRevision.kitchenDayPlan.customerMenus.entries()) {
    menus.push({
      revisionId: planRevision.id,
      position: menuPosition,
      subscriptionId: menu.subscriptionId,
      customerId: menu.customerId,
    });
    for (const [mealPosition, meal] of menu.plannedMeals.entries()) {
      meals.push({
        revisionId: planRevision.id,
        menuPosition,
        position: mealPosition,
        mealType: meal.mealType,
      });
      for (const [position, recipeId] of meal.recipeIds.entries()) {
        assignments.push({
          revisionId: planRevision.id,
          menuPosition,
          mealPosition,
          position,
          recipeId,
        });
      }
    }
  }
  return {
    revision: {
      id: planRevision.id,
      serviceDate: planRevision.serviceDate,
      revisionNumber: planRevision.revisionNumber,
      reason: planRevision.reason,
      source: planRevision.source,
      plannerVersion: planRevision.plannerVersion,
      dailyDishCount: planRevision.dailyDishCount,
      optimalDailyDishCount: planRevision.optimalDailyDishCount,
    },
    menus,
    meals,
    assignments,
    dishRequirements: planRevision.dishRequirements.map((requirement, position) => ({
      revisionId: planRevision.id,
      position,
      recipeId: requirement.recipeId,
      quantity: requirement.quantity,
    })),
  };
}

export function mapRowsToPlanRevision(
  revisionRow: SqlitePlanRevisionRow,
  menuRows: readonly SqlitePlanRevisionMenuRow[],
  mealRows: readonly SqlitePlanRevisionMealRow[],
  assignmentRows: readonly SqlitePlanRevisionAssignmentRow[],
  dishRequirementRows: readonly SqlitePlanRevisionDishRequirementRow[],
): PlanRevision {
  const id = textIdentifier(revisionRow.id);
  const serviceDate = textIdentifier(revisionRow.serviceDate);
  const issues: StoredIssue[] = [];
  validateMetadataTypes(revisionRow, issues);
  validateOwnedRows(id, menuRows, mealRows, assignmentRows, dishRequirementRows, issues);
  validateChildReferences(menuRows, mealRows, assignmentRows, issues);

  const menus = sortRows(menuRows, (row) => row.position).map((menu, menuIndex) => {
    const menuPath = `/kitchen_day_plan/customer_menus/${menuIndex}`;
    validatePosition(menu.position, menuIndex, `${menuPath}/position`, issues);
    const meals = sortRows(
      mealRows.filter((row) => row.menuPosition === menu.position),
      (row) => row.position,
    ).map((meal, mealIndex) => {
      const mealPath = `${menuPath}/planned_meals/${mealIndex}`;
      validatePosition(meal.menuPosition, menuIndex, `${mealPath}/menu_position`, issues);
      validatePosition(meal.position, mealIndex, `${mealPath}/position`, issues);
      const recipeIds = sortRows(
        assignmentRows.filter(
          (row) => row.menuPosition === menu.position && row.mealPosition === meal.position,
        ),
        (row) => row.position,
      ).map((assignment, assignmentIndex) => {
        const path = `${mealPath}/recipe_ids/${assignmentIndex}`;
        validatePosition(assignment.menuPosition, menuIndex, `${path}/menu_position`, issues);
        validatePosition(assignment.mealPosition, mealIndex, `${path}/meal_position`, issues);
        validatePosition(assignment.position, assignmentIndex, `${path}/position`, issues);
        if (typeof assignment.recipeId !== "string") issues.push(typeIssue(path, "text"));
        return typeof assignment.recipeId === "string" ? assignment.recipeId : "";
      });
      if (typeof meal.mealType !== "string") {
        issues.push(typeIssue(`${mealPath}/meal_type`, "text"));
      }
      return {
        mealType: typeof meal.mealType === "string" ? meal.mealType : "",
        recipeIds,
      };
    });
    if (typeof menu.subscriptionId !== "string") {
      issues.push(typeIssue(`${menuPath}/subscription_id`, "text"));
    }
    if (typeof menu.customerId !== "string") {
      issues.push(typeIssue(`${menuPath}/customer_id`, "text"));
    }
    return {
      serviceDate,
      subscriptionId: typeof menu.subscriptionId === "string" ? menu.subscriptionId : "",
      customerId: typeof menu.customerId === "string" ? menu.customerId : "",
      plannedMeals: meals,
    };
  });

  const dishRequirements = sortRows(dishRequirementRows, (row) => row.position).map(
    (row, index) => {
      const path = `/dish_requirements/${index}`;
      validatePosition(row.position, index, `${path}/position`, issues);
      if (typeof row.recipeId !== "string") issues.push(typeIssue(`${path}/recipe_id`, "text"));
      if (typeof row.quantity !== "number") issues.push(typeIssue(`${path}/quantity`, "integer"));
      return {
        recipeId: typeof row.recipeId === "string" ? row.recipeId : "",
        quantity: typeof row.quantity === "number" ? row.quantity : -1,
      };
    },
  );

  if (issues.length > 0) throw new KitchenPlanMappingError(serviceDate, id, issues);
  const validation = validatePlanRevision({
    id,
    serviceDate,
    revisionNumber: revisionRow.revisionNumber as number,
    reason: revisionRow.reason as string,
    source: revisionRow.source as string,
    plannerVersion: revisionRow.plannerVersion as string | null,
    dailyDishCount: revisionRow.dailyDishCount as number,
    optimalDailyDishCount: revisionRow.optimalDailyDishCount as number | null,
    kitchenDayPlan: { serviceDate, customerMenus: menus },
    dishRequirements,
  });
  if (validation.kind === "invalid") {
    throw new KitchenPlanMappingError(serviceDate, id, validation.issues);
  }
  return validation.planRevision;
}

export function mapRowsToStoredPlan(
  storedPlanRow: SqliteStoredPlanRow,
  planRevision: PlanRevision,
): StoredPlan {
  const serviceDate = textIdentifier(storedPlanRow.serviceDate);
  const currentRevisionId = textIdentifier(storedPlanRow.currentRevisionId);
  const issues: StoredIssue[] = [];
  if (typeof storedPlanRow.serviceDate !== "string")
    issues.push(typeIssue("/service_date", "text"));
  if (typeof storedPlanRow.currentRevisionId !== "string") {
    issues.push(typeIssue("/current_revision_id", "text"));
  }
  if (issues.length > 0) {
    throw new KitchenPlanMappingError(serviceDate, currentRevisionId, issues);
  }
  const validation = validateStoredPlan({
    serviceDate,
    currentRevisionId,
    currentRevision: planRevision,
  });
  if (validation.kind === "invalid") {
    throw new KitchenPlanMappingError(serviceDate, currentRevisionId, validation.issues);
  }
  return validation.storedPlan;
}

function validateMetadataTypes(row: SqlitePlanRevisionRow, issues: StoredIssue[]): void {
  const fields: readonly [
    string,
    unknown,
    "text" | "integer" | "nullable text" | "nullable integer",
  ][] = [
    ["/id", row.id, "text"],
    ["/service_date", row.serviceDate, "text"],
    ["/revision_number", row.revisionNumber, "integer"],
    ["/reason", row.reason, "text"],
    ["/source", row.source, "text"],
    ["/planner_version", row.plannerVersion, "nullable text"],
    ["/daily_dish_count", row.dailyDishCount, "integer"],
    ["/optimal_daily_dish_count", row.optimalDailyDishCount, "nullable integer"],
  ];
  for (const [path, value, expected] of fields) {
    const valid =
      expected === "text"
        ? typeof value === "string"
        : expected === "integer"
          ? typeof value === "number"
          : expected === "nullable text"
            ? value === null || typeof value === "string"
            : value === null || typeof value === "number";
    if (!valid) issues.push(typeIssue(path, expected));
  }
}

function validateOwnedRows(
  revisionId: string,
  menus: readonly SqlitePlanRevisionMenuRow[],
  meals: readonly SqlitePlanRevisionMealRow[],
  assignments: readonly SqlitePlanRevisionAssignmentRow[],
  dishes: readonly SqlitePlanRevisionDishRequirementRow[],
  issues: StoredIssue[],
): void {
  for (const [family, rows] of [
    ["menus", menus],
    ["meals", meals],
    ["assignments", assignments],
    ["dish_requirements", dishes],
  ] as const) {
    for (const [index, row] of rows.entries()) {
      if (row.revisionId !== revisionId) {
        issues.push({
          path: `/${family}/${index}/revision_id`,
          code: "reference_mismatch",
          message: "Stored child rows must reference their Plan Revision.",
        });
      }
    }
  }
}

function validateChildReferences(
  menus: readonly SqlitePlanRevisionMenuRow[],
  meals: readonly SqlitePlanRevisionMealRow[],
  assignments: readonly SqlitePlanRevisionAssignmentRow[],
  issues: StoredIssue[],
): void {
  const menuPositions = new Set(menus.map((row) => row.position));
  for (const [index, meal] of meals.entries()) {
    if (!menuPositions.has(meal.menuPosition)) {
      issues.push({
        path: `/meals/${index}/menu_position`,
        code: "reference_mismatch",
        message: "Stored Planned Meals must reference a Customer Menu row.",
      });
    }
  }
  const mealPositions = new Set(
    meals.map((row) => `${String(row.menuPosition)}:${String(row.position)}`),
  );
  for (const [index, assignment] of assignments.entries()) {
    if (
      !mealPositions.has(`${String(assignment.menuPosition)}:${String(assignment.mealPosition)}`)
    ) {
      issues.push({
        path: `/assignments/${index}/meal_position`,
        code: "reference_mismatch",
        message: "Stored Recipe assignments must reference a Planned Meal row.",
      });
    }
  }
}

function validatePosition(
  value: unknown,
  expected: number,
  path: string,
  issues: StoredIssue[],
): void {
  if (value !== expected) {
    issues.push({
      path,
      code: "invalid_position",
      message: `Stored positions must be contiguous from zero; expected ${expected}.`,
    });
  }
}

function sortRows<T>(rows: readonly T[], position: (row: T) => unknown): T[] {
  return [...rows].sort((left, right) => Number(position(left)) - Number(position(right)));
}

function typeIssue(path: string, expected: string): StoredIssue {
  return { path, code: "invalid_type", message: `Stored value must be ${expected}.` };
}

function textIdentifier(value: unknown): string {
  return typeof value === "string" ? value : String(value ?? "<missing>");
}
