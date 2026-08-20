import {
  type PlanTemplate,
  type PlanTemplateValidationIssue,
  type Subscription,
  type SubscriptionValidationIssue,
  validatePlanTemplate,
  validateSubscription,
} from "@lodya/domain";

export type SqlitePlanTemplateRow = Readonly<{ id: unknown; name: unknown }>;
export type SqliteTemplateDayRow = Readonly<{
  planTemplateId: unknown;
  position: unknown;
}>;
export type SqliteMealRequirementRow = Readonly<{
  planTemplateId: unknown;
  templateDayPosition: unknown;
  position: unknown;
  mealType: unknown;
  requiredRecipeCount: unknown;
}>;
export type SqliteFixedRecipeRow = Readonly<{
  planTemplateId: unknown;
  templateDayPosition: unknown;
  mealRequirementPosition: unknown;
  position: unknown;
  recipeId: unknown;
}>;
export type SqliteSubscriptionRow = Readonly<{
  id: unknown;
  customerId: unknown;
  planTemplateId: unknown;
  startDate: unknown;
  endDate: unknown;
}>;

type StoredIssue = Readonly<{ path: string; code: string; message: string }>;

export type PlanTemplateRows = Readonly<{
  planTemplate: Readonly<{ id: string; name: string }>;
  templateDays: readonly Readonly<{ planTemplateId: string; position: number }>[];
  mealRequirements: readonly Readonly<{
    planTemplateId: string;
    templateDayPosition: number;
    position: number;
    mealType: string;
    requiredRecipeCount: number;
  }>[];
  fixedRecipes: readonly Readonly<{
    planTemplateId: string;
    templateDayPosition: number;
    mealRequirementPosition: number;
    position: number;
    recipeId: string;
  }>[];
}>;

export type SubscriptionRow = Readonly<{
  id: string;
  customerId: string;
  planTemplateId: string;
  startDate: string;
  endDate: string;
}>;

export class PlanTemplateMappingError extends Error {
  readonly code = "PLAN_TEMPLATE_ROW_INVALID";

  constructor(
    readonly planTemplateId: string,
    readonly issues: readonly StoredIssue[],
  ) {
    const first = issues[0];
    super(
      first === undefined
        ? `Stored Plan Template "${planTemplateId}" is invalid.`
        : `Stored Plan Template "${planTemplateId}" is invalid: ${first.code} at ${first.path}.`,
    );
    this.name = "PlanTemplateMappingError";
  }
}

export class SubscriptionMappingError extends Error {
  readonly code = "SUBSCRIPTION_ROW_INVALID";

  constructor(
    readonly subscriptionId: string,
    readonly issues: readonly StoredIssue[],
  ) {
    const first = issues[0];
    super(
      first === undefined
        ? `Stored Subscription "${subscriptionId}" is invalid.`
        : `Stored Subscription "${subscriptionId}" is invalid: ${first.code} at ${first.path}.`,
    );
    this.name = "SubscriptionMappingError";
  }
}

export function mapPlanTemplateToRows(planTemplate: PlanTemplate): PlanTemplateRows {
  const validation = validatePlanTemplate(planTemplate);
  if (validation.kind === "invalid") {
    throw new PlanTemplateMappingError(planTemplate.id, validation.issues);
  }

  const templateDays: PlanTemplateRows["templateDays"][number][] = [];
  const mealRequirements: PlanTemplateRows["mealRequirements"][number][] = [];
  const fixedRecipes: PlanTemplateRows["fixedRecipes"][number][] = [];
  for (const [dayPosition, day] of planTemplate.templateDays.entries()) {
    templateDays.push({ planTemplateId: planTemplate.id, position: dayPosition });
    for (const [requirementPosition, requirement] of day.mealRequirements.entries()) {
      mealRequirements.push({
        planTemplateId: planTemplate.id,
        templateDayPosition: dayPosition,
        position: requirementPosition,
        mealType: requirement.mealType,
        requiredRecipeCount: requirement.requiredRecipeCount,
      });
      for (const [position, recipeId] of requirement.fixedRecipeIds.entries()) {
        fixedRecipes.push({
          planTemplateId: planTemplate.id,
          templateDayPosition: dayPosition,
          mealRequirementPosition: requirementPosition,
          position,
          recipeId,
        });
      }
    }
  }
  return {
    planTemplate: { id: planTemplate.id, name: planTemplate.name },
    templateDays,
    mealRequirements,
    fixedRecipes,
  };
}

export function mapRowsToPlanTemplate(
  planTemplateRow: SqlitePlanTemplateRow,
  templateDayRows: readonly SqliteTemplateDayRow[],
  mealRequirementRows: readonly SqliteMealRequirementRow[],
  fixedRecipeRows: readonly SqliteFixedRecipeRow[],
): PlanTemplate {
  const planTemplateId = textIdentifier(planTemplateRow.id);
  const issues: StoredIssue[] = [];
  if (typeof planTemplateRow.id !== "string") issues.push(typeIssue("/id", "text"));
  if (typeof planTemplateRow.name !== "string") issues.push(typeIssue("/name", "text"));

  const templateDays = sortRows(templateDayRows, (row) => row.position).map((dayRow, dayIndex) => {
    const dayPath = `/template_days/${dayIndex}`;
    validateReference(dayRow.planTemplateId, planTemplateId, `${dayPath}/plan_template_id`, issues);
    validatePosition(dayRow.position, dayIndex, `${dayPath}/position`, issues);
    const requirements = sortRows(
      mealRequirementRows.filter((row) => row.templateDayPosition === dayRow.position),
      (row) => row.position,
    ).map((requirementRow, requirementIndex) => {
      const requirementPath = `${dayPath}/meal_requirements/${requirementIndex}`;
      validateReference(
        requirementRow.planTemplateId,
        planTemplateId,
        `${requirementPath}/plan_template_id`,
        issues,
      );
      validatePosition(
        requirementRow.templateDayPosition,
        dayIndex,
        `${requirementPath}/template_day_position`,
        issues,
      );
      validatePosition(
        requirementRow.position,
        requirementIndex,
        `${requirementPath}/position`,
        issues,
      );
      if (typeof requirementRow.mealType !== "string") {
        issues.push(typeIssue(`${requirementPath}/meal_type`, "text"));
      }
      if (typeof requirementRow.requiredRecipeCount !== "number") {
        issues.push(typeIssue(`${requirementPath}/required_recipe_count`, "integer"));
      }
      const fixedRecipeIds = sortRows(
        fixedRecipeRows.filter(
          (row) =>
            row.templateDayPosition === dayRow.position &&
            row.mealRequirementPosition === requirementRow.position,
        ),
        (row) => row.position,
      ).flatMap((fixedRow, fixedIndex) => {
        const fixedPath = `${requirementPath}/fixed_recipe_ids/${fixedIndex}`;
        validateReference(
          fixedRow.planTemplateId,
          planTemplateId,
          `${fixedPath}/plan_template_id`,
          issues,
        );
        validatePosition(
          fixedRow.templateDayPosition,
          dayIndex,
          `${fixedPath}/template_day_position`,
          issues,
        );
        validatePosition(
          fixedRow.mealRequirementPosition,
          requirementIndex,
          `${fixedPath}/meal_requirement_position`,
          issues,
        );
        validatePosition(fixedRow.position, fixedIndex, `${fixedPath}/position`, issues);
        if (typeof fixedRow.recipeId !== "string") {
          issues.push(typeIssue(fixedPath, "text"));
          return [];
        }
        return [fixedRow.recipeId];
      });
      return {
        mealType: typeof requirementRow.mealType === "string" ? requirementRow.mealType : "",
        requiredRecipeCount:
          typeof requirementRow.requiredRecipeCount === "number"
            ? requirementRow.requiredRecipeCount
            : -1,
        fixedRecipeIds,
      };
    });
    return { mealRequirements: requirements };
  });

  if (issues.length > 0) throw new PlanTemplateMappingError(planTemplateId, issues);
  const validation = validatePlanTemplate({
    id: planTemplateId,
    name: planTemplateRow.name as string,
    templateDays,
  });
  if (validation.kind === "invalid") {
    throw planTemplateDomainError(planTemplateId, validation.issues);
  }
  return validation.planTemplate;
}

export function mapSubscriptionToRow(subscription: Subscription): SubscriptionRow {
  const validation = validateSubscription(subscription);
  if (validation.kind === "invalid") {
    throw new SubscriptionMappingError(subscription.id, validation.issues);
  }
  return {
    id: subscription.id,
    customerId: subscription.customerId,
    planTemplateId: subscription.planTemplateId,
    startDate: subscription.startDate,
    endDate: subscription.endDate,
  };
}

export function mapRowToSubscription(row: SqliteSubscriptionRow): Subscription {
  const subscriptionId = textIdentifier(row.id);
  const fields = [
    ["/id", row.id],
    ["/customer_id", row.customerId],
    ["/plan_template_id", row.planTemplateId],
    ["/start_date", row.startDate],
    ["/end_date", row.endDate],
  ] as const;
  const issues = fields.flatMap(([path, value]) =>
    typeof value === "string" ? [] : [typeIssue(path, "text")],
  );
  if (issues.length > 0) throw new SubscriptionMappingError(subscriptionId, issues);
  const validation = validateSubscription({
    id: row.id as string,
    customerId: row.customerId as string,
    planTemplateId: row.planTemplateId as string,
    startDate: row.startDate as string,
    endDate: row.endDate as string,
  });
  if (validation.kind === "invalid") {
    throw subscriptionDomainError(subscriptionId, validation.issues);
  }
  return validation.subscription;
}

function sortRows<T>(rows: readonly T[], position: (row: T) => unknown): T[] {
  return [...rows].sort((left, right) => Number(position(left)) - Number(position(right)));
}

function validateReference(
  value: unknown,
  expected: string,
  path: string,
  issues: StoredIssue[],
): void {
  if (value !== expected) {
    issues.push({
      path,
      code: "invalid_stored_reference",
      message: "Stored child row must reference its Plan Template.",
    });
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
      code: "invalid_stored_position",
      message: "Stored collection positions must be contiguous from zero.",
    });
  }
}

function typeIssue(path: string, type: string): StoredIssue {
  return { path, code: "invalid_stored_type", message: `Stored value must be ${type}.` };
}

function textIdentifier(value: unknown): string {
  return typeof value === "string" ? value : "<unknown>";
}

function planTemplateDomainError(
  id: string,
  issues: readonly PlanTemplateValidationIssue[],
): PlanTemplateMappingError {
  return new PlanTemplateMappingError(id, issues);
}

function subscriptionDomainError(
  id: string,
  issues: readonly SubscriptionValidationIssue[],
): SubscriptionMappingError {
  return new SubscriptionMappingError(id, issues);
}
