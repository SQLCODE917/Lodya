import {
  type ApiIssueJson,
  type ContractParseResult,
  RECIPE_MEAL_TYPES,
  type RecipeMealTypeJson,
} from "./recipe-contract.js";

export type MealRequirementJson = Readonly<{
  meal_type: RecipeMealTypeJson;
  required_recipe_count: number;
  fixed_recipe_ids: readonly string[];
}>;

export type TemplateDayJson = Readonly<{
  meal_requirements: readonly MealRequirementJson[];
}>;

export type PlanTemplateJson = Readonly<{
  id: string;
  name: string;
  template_days: readonly TemplateDayJson[];
}>;

export type PlanTemplateUpdateJson = Omit<PlanTemplateJson, "id">;
export type PlanTemplateListResponseJson = Readonly<{
  plan_templates: readonly PlanTemplateJson[];
}>;
export type PlanTemplateMutationResponseJson = Readonly<{
  plan_template: PlanTemplateJson;
}>;

export type SubscriptionJson = Readonly<{
  id: string;
  customer_id: string;
  plan_template_id: string;
  start_date: string;
  end_date: string;
}>;

export type SubscriptionUpdateJson = Omit<SubscriptionJson, "id">;
export type SubscriptionListResponseJson = Readonly<{
  subscriptions: readonly SubscriptionJson[];
}>;
export type SubscriptionMutationResponseJson = Readonly<{
  subscription: SubscriptionJson;
}>;

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const MEAL_TYPES: ReadonlySet<string> = new Set(RECIPE_MEAL_TYPES);
const PLAN_TEMPLATE_FIELDS = ["id", "name", "template_days"] as const;
const PLAN_TEMPLATE_UPDATE_FIELDS = ["name", "template_days"] as const;
const SUBSCRIPTION_FIELDS = [
  "id",
  "customer_id",
  "plan_template_id",
  "start_date",
  "end_date",
] as const;
const SUBSCRIPTION_UPDATE_FIELDS = [
  "customer_id",
  "plan_template_id",
  "start_date",
  "end_date",
] as const;

export function parseCreatePlanTemplateRequest(
  value: unknown,
): ContractParseResult<PlanTemplateJson> {
  const parsed = parsePlanTemplate(value, true);
  return parsed.kind === "invalid" ? parsed : valid(parsed.value as PlanTemplateJson);
}

export function parseUpdatePlanTemplateRequest(
  value: unknown,
): ContractParseResult<PlanTemplateUpdateJson> {
  const parsed = parsePlanTemplate(value, false);
  return parsed.kind === "invalid" ? parsed : valid(parsed.value as PlanTemplateUpdateJson);
}

export function parsePlanTemplateListResponse(
  value: unknown,
): ContractParseResult<PlanTemplateListResponseJson> {
  const outer = parseRecord(value, ["plan_templates"]);
  if (outer.kind === "invalid") return outer;
  if (!Array.isArray(outer.value.plan_templates)) {
    return invalid([typeIssue("/plan_templates", "an array")]);
  }
  const planTemplates: PlanTemplateJson[] = [];
  const issues: ApiIssueJson[] = [];
  for (const [index, item] of outer.value.plan_templates.entries()) {
    const parsed = parsePlanTemplate(item, true);
    if (parsed.kind === "valid") planTemplates.push(parsed.value as PlanTemplateJson);
    else issues.push(...prefixIssues(`/plan_templates/${index}`, parsed.issues));
  }
  return issues.length > 0 ? invalid(issues) : valid({ plan_templates: planTemplates });
}

export function parsePlanTemplateMutationResponse(
  value: unknown,
): ContractParseResult<PlanTemplateMutationResponseJson> {
  const outer = parseRecord(value, ["plan_template"]);
  if (outer.kind === "invalid") return outer;
  const parsed = parsePlanTemplate(outer.value.plan_template, true);
  return parsed.kind === "invalid"
    ? invalid(prefixIssues("/plan_template", parsed.issues))
    : valid({ plan_template: parsed.value as PlanTemplateJson });
}

export function parseCreateSubscriptionRequest(
  value: unknown,
): ContractParseResult<SubscriptionJson> {
  const parsed = parseSubscription(value, true);
  return parsed.kind === "invalid" ? parsed : valid(parsed.value as SubscriptionJson);
}

export function parseUpdateSubscriptionRequest(
  value: unknown,
): ContractParseResult<SubscriptionUpdateJson> {
  const parsed = parseSubscription(value, false);
  return parsed.kind === "invalid" ? parsed : valid(parsed.value as SubscriptionUpdateJson);
}

export function parseSubscriptionListResponse(
  value: unknown,
): ContractParseResult<SubscriptionListResponseJson> {
  const outer = parseRecord(value, ["subscriptions"]);
  if (outer.kind === "invalid") return outer;
  if (!Array.isArray(outer.value.subscriptions)) {
    return invalid([typeIssue("/subscriptions", "an array")]);
  }
  const subscriptions: SubscriptionJson[] = [];
  const issues: ApiIssueJson[] = [];
  for (const [index, item] of outer.value.subscriptions.entries()) {
    const parsed = parseSubscription(item, true);
    if (parsed.kind === "valid") subscriptions.push(parsed.value as SubscriptionJson);
    else issues.push(...prefixIssues(`/subscriptions/${index}`, parsed.issues));
  }
  return issues.length > 0 ? invalid(issues) : valid({ subscriptions });
}

export function parseSubscriptionMutationResponse(
  value: unknown,
): ContractParseResult<SubscriptionMutationResponseJson> {
  const outer = parseRecord(value, ["subscription"]);
  if (outer.kind === "invalid") return outer;
  const parsed = parseSubscription(outer.value.subscription, true);
  return parsed.kind === "invalid"
    ? invalid(prefixIssues("/subscription", parsed.issues))
    : valid({ subscription: parsed.value as SubscriptionJson });
}

function parsePlanTemplate(
  value: unknown,
  withIdentifier: boolean,
): ContractParseResult<PlanTemplateJson | PlanTemplateUpdateJson> {
  const record = parseRecord(
    value,
    withIdentifier ? PLAN_TEMPLATE_FIELDS : PLAN_TEMPLATE_UPDATE_FIELDS,
  );
  if (record.kind === "invalid") return record;
  const issues: ApiIssueJson[] = [];
  if (withIdentifier) validateUuid(record.value.id, "/id", "Plan Template", issues);
  if (typeof record.value.name !== "string") issues.push(typeIssue("/name", "a string"));
  if (!Array.isArray(record.value.template_days)) {
    issues.push(typeIssue("/template_days", "an array"));
  } else {
    for (const [dayIndex, value] of record.value.template_days.entries()) {
      const dayPath = `/template_days/${dayIndex}`;
      const day = parseRecord(value, ["meal_requirements"], dayPath);
      if (day.kind === "invalid") {
        issues.push(...day.issues);
        continue;
      }
      if (!Array.isArray(day.value.meal_requirements)) {
        issues.push(typeIssue(`${dayPath}/meal_requirements`, "an array"));
        continue;
      }
      for (const [requirementIndex, value] of day.value.meal_requirements.entries()) {
        parseMealRequirement(value, `${dayPath}/meal_requirements/${requirementIndex}`, issues);
      }
    }
  }
  return issues.length > 0 ? invalid(issues) : valid(value as PlanTemplateJson);
}

function parseMealRequirement(value: unknown, path: string, issues: ApiIssueJson[]): void {
  const requirement = parseRecord(
    value,
    ["meal_type", "required_recipe_count", "fixed_recipe_ids"],
    path,
  );
  if (requirement.kind === "invalid") {
    issues.push(...requirement.issues);
    return;
  }
  if (typeof requirement.value.meal_type !== "string") {
    issues.push(typeIssue(`${path}/meal_type`, "a string"));
  } else if (!MEAL_TYPES.has(requirement.value.meal_type)) {
    issues.push({
      path: `${path}/meal_type`,
      code: "invalid_value",
      message: `"${requirement.value.meal_type}" is not a Meal Type.`,
    });
  }
  if (!Number.isInteger(requirement.value.required_recipe_count)) {
    issues.push(typeIssue(`${path}/required_recipe_count`, "an integer"));
  }
  if (!Array.isArray(requirement.value.fixed_recipe_ids)) {
    issues.push(typeIssue(`${path}/fixed_recipe_ids`, "an array"));
  } else {
    for (const [index, recipeId] of requirement.value.fixed_recipe_ids.entries()) {
      validateUuid(recipeId, `${path}/fixed_recipe_ids/${index}`, "Recipe", issues);
    }
  }
}

function parseSubscription(
  value: unknown,
  withIdentifier: boolean,
): ContractParseResult<SubscriptionJson | SubscriptionUpdateJson> {
  const record = parseRecord(
    value,
    withIdentifier ? SUBSCRIPTION_FIELDS : SUBSCRIPTION_UPDATE_FIELDS,
  );
  if (record.kind === "invalid") return record;
  const issues: ApiIssueJson[] = [];
  if (withIdentifier) validateUuid(record.value.id, "/id", "Subscription", issues);
  validateUuid(record.value.customer_id, "/customer_id", "Customer", issues);
  validateUuid(record.value.plan_template_id, "/plan_template_id", "Plan Template", issues);
  validateDate(record.value.start_date, "/start_date", issues);
  validateDate(record.value.end_date, "/end_date", issues);
  return issues.length > 0 ? invalid(issues) : valid(value as SubscriptionJson);
}

function validateUuid(value: unknown, path: string, label: string, issues: ApiIssueJson[]): void {
  if (typeof value !== "string") {
    issues.push(typeIssue(path, "a string"));
  } else if (!UUID_V4.test(value)) {
    issues.push({
      path,
      code: "invalid_format",
      message: `${label} identifiers must be canonical lowercase UUID v4 values.`,
    });
  }
}

function validateDate(value: unknown, path: string, issues: ApiIssueJson[]): void {
  if (typeof value !== "string") {
    issues.push(typeIssue(path, "a string"));
  } else if (!isServiceDate(value)) {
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
  if (year < 1 || year > 9999 || month < 1 || month > 12 || day < 1) return false;
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const maximum = month === 2 ? (leap ? 29 : 28) : [4, 6, 9, 11].includes(month) ? 30 : 31;
  return day <= maximum;
}

function parseRecord<const K extends string>(
  value: unknown,
  fields: readonly K[],
  path = "",
): ContractParseResult<Record<K, unknown>> {
  if (!isRecord(value)) return invalid([typeIssue(path, "an object")]);
  const issues: ApiIssueJson[] = [];
  const fieldSet: ReadonlySet<string> = new Set(fields);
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
    if (!fieldSet.has(field)) {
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

function prefixIssues(prefix: string, issues: readonly ApiIssueJson[]): ApiIssueJson[] {
  return issues.map((issue) => ({ ...issue, path: `${prefix}${issue.path}` }));
}

function valid<T>(value: T): ContractParseResult<T> {
  return { kind: "valid", value };
}

function invalid<T = never>(issues: readonly ApiIssueJson[]): ContractParseResult<T> {
  return { kind: "invalid", issues };
}
