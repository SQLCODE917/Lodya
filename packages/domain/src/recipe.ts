import { isConstraintTag } from "./constraint-tag.js";

export const MEAL_TYPES = ["BREAKFAST", "LUNCH", "DINNER", "SNACK", "DRINK"] as const;

export type MealType = (typeof MEAL_TYPES)[number];

declare const recipeIdBrand: unique symbol;

export type RecipeId = string & { readonly [recipeIdBrand]: "RecipeId" };

export type Recipe = Readonly<{
  id: RecipeId;
  name: string;
  mealTypes: readonly MealType[];
  customerConstraintTags: readonly string[];
  withinMealTags: readonly string[];
  betweenDayTags: readonly string[];
}>;

export type RecipeCandidate = Readonly<{
  id: string;
  name: string;
  mealTypes: readonly string[];
  customerConstraintTags: readonly string[];
  withinMealTags: readonly string[];
  betweenDayTags: readonly string[];
}>;

export type RecipeValidationIssue = Readonly<{
  path: string;
  code:
    | "required"
    | "invalid_recipe_id"
    | "invalid_name"
    | "invalid_meal_type"
    | "invalid_constraint_tag"
    | "duplicate";
  message: string;
}>;

export type RecipeValidationResult =
  | Readonly<{ kind: "valid"; recipe: Recipe }>
  | Readonly<{ kind: "invalid"; issues: readonly RecipeValidationIssue[] }>;

const RECIPE_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const MEAL_TYPE_SET: ReadonlySet<string> = new Set(MEAL_TYPES);

export function isRecipeId(value: string): value is RecipeId {
  return RECIPE_ID.test(value);
}

export function validateRecipe(candidate: RecipeCandidate): RecipeValidationResult {
  const issues: RecipeValidationIssue[] = [];

  validateIdentifier(candidate.id, issues);
  validateName(candidate.name, issues);
  validateMealTypes(candidate.mealTypes, issues);
  validateTags("customerConstraintTags", candidate.customerConstraintTags, issues);
  validateTags("withinMealTags", candidate.withinMealTags, issues);
  validateTags("betweenDayTags", candidate.betweenDayTags, issues);

  if (issues.length > 0) return { kind: "invalid", issues: Object.freeze(issues) };

  return {
    kind: "valid",
    recipe: Object.freeze({
      id: candidate.id as RecipeId,
      name: candidate.name,
      mealTypes: Object.freeze([...candidate.mealTypes]) as readonly MealType[],
      customerConstraintTags: Object.freeze([...candidate.customerConstraintTags]),
      withinMealTags: Object.freeze([...candidate.withinMealTags]),
      betweenDayTags: Object.freeze([...candidate.betweenDayTags]),
    }),
  };
}

function validateIdentifier(id: string, issues: RecipeValidationIssue[]): void {
  if (id === "") {
    issues.push({ path: "/id", code: "required", message: "Enter a Recipe identifier." });
  } else if (!isRecipeId(id)) {
    issues.push({
      path: "/id",
      code: "invalid_recipe_id",
      message: "Recipe identifiers must be canonical lowercase UUID v4 values.",
    });
  }
}

function validateName(name: string, issues: RecipeValidationIssue[]): void {
  if (name.trim() === "") {
    issues.push({ path: "/name", code: "required", message: "Enter a Recipe name." });
  } else if (name !== name.trim()) {
    issues.push({
      path: "/name",
      code: "invalid_name",
      message: "Recipe names cannot start or end with whitespace.",
    });
  }
}

function validateMealTypes(mealTypes: readonly string[], issues: RecipeValidationIssue[]): void {
  if (mealTypes.length === 0) {
    issues.push({
      path: "/meal_types",
      code: "required",
      message: "Select at least one Meal Type.",
    });
    return;
  }

  const seen = new Set<string>();
  for (const [index, mealType] of mealTypes.entries()) {
    if (!MEAL_TYPE_SET.has(mealType)) {
      issues.push({
        path: `/meal_types/${index}`,
        code: "invalid_meal_type",
        message: `"${mealType}" is not a Meal Type.`,
      });
    } else if (seen.has(mealType)) {
      issues.push({
        path: `/meal_types/${index}`,
        code: "duplicate",
        message: "Meal Types must be unique.",
      });
    }
    seen.add(mealType);
  }
}

function validateTags(
  field: "customerConstraintTags" | "withinMealTags" | "betweenDayTags",
  tags: readonly string[],
  issues: RecipeValidationIssue[],
): void {
  const jsonField = {
    customerConstraintTags: "customer_constraint_tags",
    withinMealTags: "within_meal_tags",
    betweenDayTags: "between_day_tags",
  }[field];
  const seen = new Set<string>();

  for (const [index, tag] of tags.entries()) {
    if (!isConstraintTag(tag)) {
      issues.push({
        path: `/${jsonField}/${index}`,
        code: "invalid_constraint_tag",
        message: "Constraint Tags must use uppercase letters, numbers, and underscores.",
      });
    } else if (seen.has(tag)) {
      issues.push({
        path: `/${jsonField}/${index}`,
        code: "duplicate",
        message: `Constraint Tags must be unique within ${jsonField}.`,
      });
    }
    seen.add(tag);
  }
}
