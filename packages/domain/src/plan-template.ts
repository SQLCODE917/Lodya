import { type MealType, MEAL_TYPES, type Recipe, isRecipeId, type RecipeId } from "./recipe.js";

declare const planTemplateIdBrand: unique symbol;

export type PlanTemplateId = string & {
  readonly [planTemplateIdBrand]: "PlanTemplateId";
};

export type MealRequirement = Readonly<{
  mealType: MealType;
  requiredRecipeCount: number;
  fixedRecipeIds: readonly RecipeId[];
}>;

export type TemplateDay = Readonly<{
  mealRequirements: readonly MealRequirement[];
}>;

export type PlanTemplate = Readonly<{
  id: PlanTemplateId;
  name: string;
  templateDays: readonly TemplateDay[];
}>;

export type MealRequirementCandidate = Readonly<{
  mealType: string;
  requiredRecipeCount: number;
  fixedRecipeIds: readonly string[];
}>;

export type TemplateDayCandidate = Readonly<{
  mealRequirements: readonly MealRequirementCandidate[];
}>;

export type PlanTemplateCandidate = Readonly<{
  id: string;
  name: string;
  templateDays: readonly TemplateDayCandidate[];
}>;

export type PlanTemplateValidationIssue = Readonly<{
  path: string;
  code:
    | "required"
    | "invalid_plan_template_id"
    | "invalid_name"
    | "invalid_meal_type"
    | "invalid_required_recipe_count"
    | "invalid_recipe_id"
    | "duplicate"
    | "fixed_recipe_count_exceeded"
    | "fixed_recipe_reused"
    | "incompatible_meal_type";
  message: string;
}>;

export type PlanTemplateValidationResult =
  | Readonly<{ kind: "valid"; planTemplate: PlanTemplate }>
  | Readonly<{ kind: "invalid"; issues: readonly PlanTemplateValidationIssue[] }>;

export type PlanTemplateRecipeCompatibilityResult =
  | Readonly<{ kind: "valid" }>
  | Readonly<{ kind: "invalid"; issues: readonly PlanTemplateValidationIssue[] }>;

const PLAN_TEMPLATE_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

export function isPlanTemplateId(value: string): value is PlanTemplateId {
  return PLAN_TEMPLATE_ID.test(value);
}

export function validatePlanTemplate(
  candidate: PlanTemplateCandidate,
): PlanTemplateValidationResult {
  const issues: PlanTemplateValidationIssue[] = [];
  validateIdentifier(candidate.id, issues);
  validateName(candidate.name, issues);
  validateTemplateDays(candidate.templateDays, issues);

  if (issues.length > 0) return invalid(issues);

  const templateDays = candidate.templateDays.map((day) =>
    Object.freeze({
      mealRequirements: Object.freeze(
        day.mealRequirements.map((requirement) =>
          Object.freeze({
            mealType: requirement.mealType as MealType,
            requiredRecipeCount: requirement.requiredRecipeCount,
            fixedRecipeIds: Object.freeze(requirement.fixedRecipeIds as RecipeId[]),
          }),
        ),
      ),
    }),
  );
  return Object.freeze({
    kind: "valid",
    planTemplate: Object.freeze({
      id: candidate.id as PlanTemplateId,
      name: candidate.name,
      templateDays: Object.freeze(templateDays),
    }),
  });
}

export function validatePlanTemplateRecipeCompatibility(
  planTemplate: PlanTemplate,
  recipes: readonly Recipe[],
): PlanTemplateRecipeCompatibilityResult {
  const recipesById = new Map(recipes.map((recipe) => [recipe.id, recipe]));
  const issues: PlanTemplateValidationIssue[] = [];

  for (const [dayIndex, day] of planTemplate.templateDays.entries()) {
    for (const [requirementIndex, requirement] of day.mealRequirements.entries()) {
      for (const [recipeIndex, recipeId] of requirement.fixedRecipeIds.entries()) {
        const recipe = recipesById.get(recipeId);
        if (recipe !== undefined && !recipe.mealTypes.includes(requirement.mealType)) {
          issues.push({
            path: `/template_days/${dayIndex}/meal_requirements/${requirementIndex}/fixed_recipe_ids/${recipeIndex}`,
            code: "incompatible_meal_type",
            message: `Fixed Recipe "${recipeId}" does not allow Meal Type "${requirement.mealType}".`,
          });
        }
      }
    }
  }

  return issues.length === 0 ? Object.freeze({ kind: "valid" }) : invalid(issues);
}

function validateIdentifier(id: string, issues: PlanTemplateValidationIssue[]): void {
  if (id === "") {
    issues.push({ path: "/id", code: "required", message: "Enter a Plan Template identifier." });
  } else if (!isPlanTemplateId(id)) {
    issues.push({
      path: "/id",
      code: "invalid_plan_template_id",
      message: "Plan Template identifiers must be canonical lowercase UUID v4 values.",
    });
  }
}

function validateName(name: string, issues: PlanTemplateValidationIssue[]): void {
  if (name.trim() === "") {
    issues.push({ path: "/name", code: "required", message: "Enter a Plan Template name." });
  } else if (name !== name.trim()) {
    issues.push({
      path: "/name",
      code: "invalid_name",
      message: "Plan Template names cannot start or end with whitespace.",
    });
  }
}

function validateTemplateDays(
  templateDays: readonly TemplateDayCandidate[],
  issues: PlanTemplateValidationIssue[],
): void {
  if (templateDays.length === 0) {
    issues.push({
      path: "/template_days",
      code: "required",
      message: "Add at least one Template Day.",
    });
    return;
  }

  for (const [dayIndex, day] of templateDays.entries()) {
    const dayPath = `/template_days/${dayIndex}/meal_requirements`;
    if (day.mealRequirements.length !== MEAL_TYPES.length) {
      issues.push({
        path: dayPath,
        code: "required",
        message: "Each Template Day must contain all five Meal Types in canonical order.",
      });
    }
    const seenAcrossMealTypes = new Map<string, number>();
    for (const [requirementIndex, requirement] of day.mealRequirements.entries()) {
      const path = `${dayPath}/${requirementIndex}`;
      const expectedMealType = MEAL_TYPES[requirementIndex];
      if (expectedMealType === undefined || requirement.mealType !== expectedMealType) {
        issues.push({
          path: `${path}/meal_type`,
          code: "invalid_meal_type",
          message:
            expectedMealType === undefined
              ? `"${requirement.mealType}" is not expected in a Template Day.`
              : `Meal Type "${expectedMealType}" is required at position ${requirementIndex}.`,
        });
      }

      if (
        !Number.isInteger(requirement.requiredRecipeCount) ||
        requirement.requiredRecipeCount < 0
      ) {
        issues.push({
          path: `${path}/required_recipe_count`,
          code: "invalid_required_recipe_count",
          message: "Required Recipe counts must be non-negative integers.",
        });
      }

      const seenWithinRequirement = new Set<string>();
      for (const [recipeIndex, recipeId] of requirement.fixedRecipeIds.entries()) {
        const recipePath = `${path}/fixed_recipe_ids/${recipeIndex}`;
        if (!isRecipeId(recipeId)) {
          issues.push({
            path: recipePath,
            code: "invalid_recipe_id",
            message: "Recipe references must be canonical lowercase UUID v4 values.",
          });
        } else if (seenWithinRequirement.has(recipeId)) {
          issues.push({
            path: recipePath,
            code: "duplicate",
            message: "Fixed Recipe references must be unique within a Meal Type.",
          });
        } else {
          const previousRequirement = seenAcrossMealTypes.get(recipeId);
          if (previousRequirement !== undefined && previousRequirement !== requirementIndex) {
            issues.push({
              path: recipePath,
              code: "fixed_recipe_reused",
              message: "A Fixed Recipe can appear in only one Meal Type per Template Day.",
            });
          } else {
            seenAcrossMealTypes.set(recipeId, requirementIndex);
          }
        }
        seenWithinRequirement.add(recipeId);
      }

      if (
        Number.isInteger(requirement.requiredRecipeCount) &&
        requirement.requiredRecipeCount >= 0 &&
        requirement.fixedRecipeIds.length > requirement.requiredRecipeCount
      ) {
        issues.push({
          path: `${path}/fixed_recipe_ids`,
          code: "fixed_recipe_count_exceeded",
          message: "Fixed Recipe count cannot exceed the required Recipe count.",
        });
      }
    }
  }
}

function invalid(
  issues: PlanTemplateValidationIssue[],
): Readonly<{ kind: "invalid"; issues: readonly PlanTemplateValidationIssue[] }> {
  return Object.freeze({
    kind: "invalid",
    issues: Object.freeze(issues.map((issue) => Object.freeze(issue))),
  });
}
