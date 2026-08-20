import {
  type ApiIssueJson,
  type ContractParseResult,
  RECIPE_MEAL_TYPES,
  type RecipeMealTypeJson,
} from "./recipe-contract.js";

export type PlannedMealJson = Readonly<{
  meal_type: RecipeMealTypeJson;
  recipe_ids: readonly string[];
}>;
export type CustomerMenuJson = Readonly<{
  service_date: string;
  subscription_id: string;
  customer_id: string;
  planned_meals: readonly PlannedMealJson[];
}>;
export type KitchenDayPlanJson = Readonly<{
  service_date: string;
  customer_menus: readonly CustomerMenuJson[];
}>;
export type DishRequirementJson = Readonly<{ recipe_id: string; quantity: number }>;
export type PlanRevisionJson = Readonly<{
  id: string;
  service_date: string;
  revision_number: number;
  reason: string;
  source: "planner" | "manual";
  planner_version: string | null;
  daily_dish_count: number;
  optimal_daily_dish_count: number | null;
  kitchen_day_plan: KitchenDayPlanJson;
  dish_requirements: readonly DishRequirementJson[];
}>;
export type StoredPlanJson = Readonly<{
  service_date: string;
  current_revision_id: string;
  current_revision: PlanRevisionJson;
}>;
export type GenerateKitchenPlanRequestJson = Readonly<{
  service_date: string;
  search_budget: Readonly<{ maximum_explored_nodes: number }>;
}>;
export type ReplaceKitchenPlanRequestJson = Readonly<{
  current_revision_id: string;
  reason: string;
  kitchen_day_plan: KitchenDayPlanJson;
}>;
export type StoredPlanResponseJson = Readonly<{ stored_plan: StoredPlanJson }>;
export type PlanRevisionHistoryResponseJson = Readonly<{
  revisions: readonly PlanRevisionJson[];
}>;

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const MEAL_TYPES: ReadonlySet<string> = new Set(RECIPE_MEAL_TYPES);

export function parseGenerateKitchenPlanRequest(
  value: unknown,
): ContractParseResult<GenerateKitchenPlanRequestJson> {
  const record = parseRecord(value, ["service_date", "search_budget"]);
  if (record.kind === "invalid") return record;
  const issues: ApiIssueJson[] = [];
  validateDate(record.value.service_date, "/service_date", issues);
  const budget = parseRecord(
    record.value.search_budget,
    ["maximum_explored_nodes"],
    "/search_budget",
  );
  if (budget.kind === "invalid") issues.push(...budget.issues);
  else if (
    !Number.isSafeInteger(budget.value.maximum_explored_nodes) ||
    (budget.value.maximum_explored_nodes as number) < 0
  ) {
    issues.push(typeIssue("/search_budget/maximum_explored_nodes", "a non-negative safe integer"));
  }
  return issues.length > 0 ? invalid(issues) : valid(value as GenerateKitchenPlanRequestJson);
}

export function parseReplaceKitchenPlanRequest(
  value: unknown,
): ContractParseResult<ReplaceKitchenPlanRequestJson> {
  const record = parseRecord(value, ["current_revision_id", "reason", "kitchen_day_plan"]);
  if (record.kind === "invalid") return record;
  const issues: ApiIssueJson[] = [];
  validateUuid(record.value.current_revision_id, "/current_revision_id", "Plan Revision", issues);
  if (typeof record.value.reason !== "string") issues.push(typeIssue("/reason", "a string"));
  const plan = parseKitchenDayPlan(record.value.kitchen_day_plan, "/kitchen_day_plan");
  if (plan.kind === "invalid") issues.push(...plan.issues);
  return issues.length > 0 ? invalid(issues) : valid(value as ReplaceKitchenPlanRequestJson);
}

export function parseStoredPlanResponse(
  value: unknown,
): ContractParseResult<StoredPlanResponseJson> {
  const record = parseRecord(value, ["stored_plan"]);
  if (record.kind === "invalid") return record;
  const storedPlan = parseStoredPlan(record.value.stored_plan, "/stored_plan");
  return storedPlan.kind === "invalid" ? storedPlan : valid({ stored_plan: storedPlan.value });
}

export function parsePlanRevisionHistoryResponse(
  value: unknown,
): ContractParseResult<PlanRevisionHistoryResponseJson> {
  const record = parseRecord(value, ["revisions"]);
  if (record.kind === "invalid") return record;
  if (!Array.isArray(record.value.revisions)) {
    return invalid([typeIssue("/revisions", "an array")]);
  }
  const revisions: PlanRevisionJson[] = [];
  const issues: ApiIssueJson[] = [];
  for (const [index, item] of record.value.revisions.entries()) {
    const parsed = parsePlanRevision(item, `/revisions/${index}`);
    if (parsed.kind === "valid") revisions.push(parsed.value);
    else issues.push(...parsed.issues);
  }
  return issues.length > 0 ? invalid(issues) : valid({ revisions });
}

function parseStoredPlan(value: unknown, path: string): ContractParseResult<StoredPlanJson> {
  const record = parseRecord(
    value,
    ["service_date", "current_revision_id", "current_revision"],
    path,
  );
  if (record.kind === "invalid") return record;
  const issues: ApiIssueJson[] = [];
  validateDate(record.value.service_date, `${path}/service_date`, issues);
  validateUuid(
    record.value.current_revision_id,
    `${path}/current_revision_id`,
    "Plan Revision",
    issues,
  );
  const revision = parsePlanRevision(record.value.current_revision, `${path}/current_revision`);
  if (revision.kind === "invalid") issues.push(...revision.issues);
  return issues.length > 0 ? invalid(issues) : valid(value as StoredPlanJson);
}

function parsePlanRevision(value: unknown, path: string): ContractParseResult<PlanRevisionJson> {
  const record = parseRecord(
    value,
    [
      "id",
      "service_date",
      "revision_number",
      "reason",
      "source",
      "planner_version",
      "daily_dish_count",
      "optimal_daily_dish_count",
      "kitchen_day_plan",
      "dish_requirements",
    ],
    path,
  );
  if (record.kind === "invalid") return record;
  const issues: ApiIssueJson[] = [];
  validateUuid(record.value.id, `${path}/id`, "Plan Revision", issues);
  validateDate(record.value.service_date, `${path}/service_date`, issues);
  integer(record.value.revision_number, `${path}/revision_number`, issues);
  if (typeof record.value.reason !== "string") issues.push(typeIssue(`${path}/reason`, "a string"));
  if (record.value.source !== "planner" && record.value.source !== "manual") {
    issues.push({
      path: `${path}/source`,
      code: "invalid_value",
      message: 'Value must be "planner" or "manual".',
    });
  }
  nullableString(record.value.planner_version, `${path}/planner_version`, issues);
  integer(record.value.daily_dish_count, `${path}/daily_dish_count`, issues);
  nullableInteger(
    record.value.optimal_daily_dish_count,
    `${path}/optimal_daily_dish_count`,
    issues,
  );
  const plan = parseKitchenDayPlan(record.value.kitchen_day_plan, `${path}/kitchen_day_plan`);
  if (plan.kind === "invalid") issues.push(...plan.issues);
  if (!Array.isArray(record.value.dish_requirements)) {
    issues.push(typeIssue(`${path}/dish_requirements`, "an array"));
  } else {
    for (const [index, item] of record.value.dish_requirements.entries()) {
      parseDishRequirement(item, `${path}/dish_requirements/${index}`, issues);
    }
  }
  return issues.length > 0 ? invalid(issues) : valid(value as PlanRevisionJson);
}

function parseKitchenDayPlan(
  value: unknown,
  path: string,
): ContractParseResult<KitchenDayPlanJson> {
  const record = parseRecord(value, ["service_date", "customer_menus"], path);
  if (record.kind === "invalid") return record;
  const issues: ApiIssueJson[] = [];
  validateDate(record.value.service_date, `${path}/service_date`, issues);
  if (!Array.isArray(record.value.customer_menus)) {
    issues.push(typeIssue(`${path}/customer_menus`, "an array"));
  } else {
    for (const [index, item] of record.value.customer_menus.entries()) {
      parseCustomerMenu(item, `${path}/customer_menus/${index}`, issues);
    }
  }
  return issues.length > 0 ? invalid(issues) : valid(value as KitchenDayPlanJson);
}

function parseCustomerMenu(value: unknown, path: string, issues: ApiIssueJson[]): void {
  const record = parseRecord(
    value,
    ["service_date", "subscription_id", "customer_id", "planned_meals"],
    path,
  );
  if (record.kind === "invalid") {
    issues.push(...record.issues);
    return;
  }
  validateDate(record.value.service_date, `${path}/service_date`, issues);
  validateUuid(record.value.subscription_id, `${path}/subscription_id`, "Subscription", issues);
  validateUuid(record.value.customer_id, `${path}/customer_id`, "Customer", issues);
  if (!Array.isArray(record.value.planned_meals)) {
    issues.push(typeIssue(`${path}/planned_meals`, "an array"));
    return;
  }
  for (const [index, item] of record.value.planned_meals.entries()) {
    parsePlannedMeal(item, `${path}/planned_meals/${index}`, issues);
  }
}

function parsePlannedMeal(value: unknown, path: string, issues: ApiIssueJson[]): void {
  const record = parseRecord(value, ["meal_type", "recipe_ids"], path);
  if (record.kind === "invalid") {
    issues.push(...record.issues);
    return;
  }
  if (typeof record.value.meal_type !== "string") {
    issues.push(typeIssue(`${path}/meal_type`, "a string"));
  } else if (!MEAL_TYPES.has(record.value.meal_type)) {
    issues.push({
      path: `${path}/meal_type`,
      code: "invalid_value",
      message: `"${record.value.meal_type}" is not a Meal Type.`,
    });
  }
  if (!Array.isArray(record.value.recipe_ids)) {
    issues.push(typeIssue(`${path}/recipe_ids`, "an array"));
    return;
  }
  for (const [index, recipeId] of record.value.recipe_ids.entries()) {
    validateUuid(recipeId, `${path}/recipe_ids/${index}`, "Recipe", issues);
  }
}

function parseDishRequirement(value: unknown, path: string, issues: ApiIssueJson[]): void {
  const record = parseRecord(value, ["recipe_id", "quantity"], path);
  if (record.kind === "invalid") {
    issues.push(...record.issues);
    return;
  }
  validateUuid(record.value.recipe_id, `${path}/recipe_id`, "Recipe", issues);
  integer(record.value.quantity, `${path}/quantity`, issues);
}

function validateUuid(value: unknown, path: string, label: string, issues: ApiIssueJson[]): void {
  if (typeof value !== "string") issues.push(typeIssue(path, "a string"));
  else if (!UUID_V4.test(value)) {
    issues.push({
      path,
      code: "invalid_format",
      message: `${label} identifiers must be canonical lowercase UUID v4 values.`,
    });
  }
}

function validateDate(value: unknown, path: string, issues: ApiIssueJson[]): void {
  if (typeof value !== "string") issues.push(typeIssue(path, "a string"));
  else if (!isServiceDate(value)) {
    issues.push({
      path,
      code: "invalid_format",
      message: "Service Dates must be real calendar dates in YYYY-MM-DD format.",
    });
  }
}

function isServiceDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (match === null) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1 || month < 1 || month > 12 || day < 1) return false;
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const maximum = month === 2 ? (leap ? 29 : 28) : [4, 6, 9, 11].includes(month) ? 30 : 31;
  return day <= maximum;
}

function integer(value: unknown, path: string, issues: ApiIssueJson[]): void {
  if (!Number.isSafeInteger(value)) issues.push(typeIssue(path, "a safe integer"));
}

function nullableInteger(value: unknown, path: string, issues: ApiIssueJson[]): void {
  if (value !== null) integer(value, path, issues);
}

function nullableString(value: unknown, path: string, issues: ApiIssueJson[]): void {
  if (value !== null && typeof value !== "string") issues.push(typeIssue(path, "a string or null"));
}

function parseRecord<const K extends string>(
  value: unknown,
  fields: readonly K[],
  path = "",
): ContractParseResult<Record<K, unknown>> {
  if (!isRecord(value)) return invalid([typeIssue(path, "an object")]);
  const issues: ApiIssueJson[] = [];
  const allowed = new Set<string>(fields);
  for (const field of fields) {
    if (!Object.hasOwn(value, field)) {
      issues.push({
        path: `${path}/${field}`,
        code: "missing_field",
        message: `Field "${field}" is required.`,
      });
    }
  }
  for (const field of Object.keys(value).sort()) {
    if (!allowed.has(field)) {
      issues.push({
        path: `${path}/${field}`,
        code: "unknown_field",
        message: `Field "${field}" is not allowed.`,
      });
    }
  }
  return issues.length > 0 ? invalid(issues) : valid(value as Record<K, unknown>);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function typeIssue(path: string, expected: string): ApiIssueJson {
  return { path, code: "invalid_type", message: `Value must be ${expected}.` };
}

function valid<T>(value: T): ContractParseResult<T> {
  return { kind: "valid", value };
}

function invalid<T = never>(issues: readonly ApiIssueJson[]): ContractParseResult<T> {
  return { kind: "invalid", issues };
}
