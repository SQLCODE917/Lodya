import { type Recipe, type RecipeValidationIssue, validateRecipe } from "@lodya/domain";

export const RECIPE_TAG_CATEGORIES = ["CUSTOMER_CONSTRAINT", "WITHIN_MEAL", "BETWEEN_DAY"] as const;

export type RecipeTagCategory = (typeof RECIPE_TAG_CATEGORIES)[number];

export type SqliteRecipeRow = Readonly<{ id: unknown; name: unknown }>;
export type SqliteMealTypeRow = Readonly<{
  recipeId: unknown;
  position: unknown;
  mealType: unknown;
}>;
export type SqliteRecipeTagRow = Readonly<{
  recipeId: unknown;
  category: unknown;
  position: unknown;
  tag: unknown;
}>;

export type RecipeRows = Readonly<{
  recipe: Readonly<{ id: string; name: string }>;
  mealTypes: readonly Readonly<{
    recipeId: string;
    position: number;
    mealType: string;
  }>[];
  tags: readonly Readonly<{
    recipeId: string;
    category: RecipeTagCategory;
    position: number;
    tag: string;
  }>[];
}>;

type StoredRecipeIssue = Readonly<{ path: string; code: string; message: string }>;

export class RecipeMappingError extends Error {
  readonly code = "RECIPE_ROW_INVALID";

  constructor(
    readonly recipeId: string,
    readonly issues: readonly StoredRecipeIssue[],
  ) {
    const first = issues[0];
    super(
      first === undefined
        ? `Stored Recipe "${recipeId}" is invalid.`
        : `Stored Recipe "${recipeId}" is invalid: ${first.code} at ${first.path}.`,
    );
    this.name = "RecipeMappingError";
  }
}

export function mapRecipeToRows(recipe: Recipe): RecipeRows {
  const validation = validateRecipe({
    id: recipe.id,
    name: recipe.name,
    mealTypes: recipe.mealTypes,
    customerConstraintTags: recipe.customerConstraintTags,
    withinMealTags: recipe.withinMealTags,
    betweenDayTags: recipe.betweenDayTags,
  });
  if (validation.kind === "invalid") throw mappingError(recipe.id, validation.issues);

  return {
    recipe: { id: recipe.id, name: recipe.name },
    mealTypes: recipe.mealTypes.map((mealType, position) => ({
      recipeId: recipe.id,
      position,
      mealType,
    })),
    tags: [
      ...tagRows(recipe.id, "CUSTOMER_CONSTRAINT", recipe.customerConstraintTags),
      ...tagRows(recipe.id, "WITHIN_MEAL", recipe.withinMealTags),
      ...tagRows(recipe.id, "BETWEEN_DAY", recipe.betweenDayTags),
    ],
  };
}

export function mapRowsToRecipe(
  recipeRow: SqliteRecipeRow,
  mealTypeRows: readonly SqliteMealTypeRow[],
  tagRowsValue: readonly SqliteRecipeTagRow[],
): Recipe {
  const recipeId = typeof recipeRow.id === "string" ? recipeRow.id : "<unknown>";
  const structuralIssues: StoredRecipeIssue[] = [];
  if (typeof recipeRow.id !== "string") {
    structuralIssues.push(storedTypeIssue("/id", "text"));
  }
  if (typeof recipeRow.name !== "string") {
    structuralIssues.push(storedTypeIssue("/name", "text"));
  }

  const mealTypes = orderedValues(
    mealTypeRows,
    "/meal_types",
    (row) => row.position,
    (row) => row.mealType,
    structuralIssues,
  );
  const groupedTags = {
    CUSTOMER_CONSTRAINT: [] as SqliteRecipeTagRow[],
    WITHIN_MEAL: [] as SqliteRecipeTagRow[],
    BETWEEN_DAY: [] as SqliteRecipeTagRow[],
  };
  for (const [index, row] of tagRowsValue.entries()) {
    if (!RECIPE_TAG_CATEGORIES.includes(row.category as RecipeTagCategory)) {
      structuralIssues.push({
        path: `/tags/${index}/category`,
        code: "invalid_stored_value",
        message: "Stored tag category is invalid.",
      });
      continue;
    }
    groupedTags[row.category as RecipeTagCategory].push(row);
  }

  const customerConstraintTags = orderedValues(
    groupedTags.CUSTOMER_CONSTRAINT,
    "/customer_constraint_tags",
    (row) => row.position,
    (row) => row.tag,
    structuralIssues,
  );
  const withinMealTags = orderedValues(
    groupedTags.WITHIN_MEAL,
    "/within_meal_tags",
    (row) => row.position,
    (row) => row.tag,
    structuralIssues,
  );
  const betweenDayTags = orderedValues(
    groupedTags.BETWEEN_DAY,
    "/between_day_tags",
    (row) => row.position,
    (row) => row.tag,
    structuralIssues,
  );

  if (structuralIssues.length > 0) throw new RecipeMappingError(recipeId, structuralIssues);
  const validation = validateRecipe({
    id: recipeId,
    name: recipeRow.name as string,
    mealTypes,
    customerConstraintTags,
    withinMealTags,
    betweenDayTags,
  });
  if (validation.kind === "invalid") throw mappingError(recipeId, validation.issues);
  return validation.recipe;
}

function tagRows(recipeId: string, category: RecipeTagCategory, tags: readonly string[]) {
  return tags.map((tag, position) => ({ recipeId, category, position, tag }));
}

function orderedValues<T>(
  rows: readonly T[],
  path: string,
  positionOf: (row: T) => unknown,
  readValue: (row: T) => unknown,
  issues: StoredRecipeIssue[],
): string[] {
  const sorted = [...rows].sort((left, right) =>
    Number(positionOf(left)) < Number(positionOf(right)) ? -1 : 1,
  );
  const values: string[] = [];
  for (const [index, row] of sorted.entries()) {
    if (positionOf(row) !== index) {
      issues.push({
        path: `${path}/${index}`,
        code: "invalid_stored_position",
        message: "Stored collection positions must be contiguous from zero.",
      });
    }
    const value = readValue(row);
    if (typeof value !== "string") issues.push(storedTypeIssue(`${path}/${index}`, "text"));
    else values.push(value);
  }
  return values;
}

function storedTypeIssue(path: string, type: string): StoredRecipeIssue {
  return { path, code: "invalid_stored_type", message: `Stored value must be ${type}.` };
}

function mappingError(recipeId: string, issues: readonly RecipeValidationIssue[]) {
  return new RecipeMappingError(recipeId, issues);
}
