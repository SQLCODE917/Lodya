export const RECIPE_MEAL_TYPES = ["BREAKFAST", "LUNCH", "DINNER", "SNACK", "DRINK"] as const;

export type RecipeMealTypeJson = (typeof RECIPE_MEAL_TYPES)[number];

export type RecipeJson = Readonly<{
  id: string;
  name: string;
  meal_types: readonly RecipeMealTypeJson[];
  customer_constraint_tags: readonly string[];
  within_meal_tags: readonly string[];
  between_day_tags: readonly string[];
}>;

export type RecipeUpdateJson = Omit<RecipeJson, "id">;
export type RecipeListResponseJson = Readonly<{ recipes: readonly RecipeJson[] }>;
export type RecipeMutationResponseJson = Readonly<{ recipe: RecipeJson }>;

export type ApiIssueJson = Readonly<{ path: string; code: string; message: string }>;
export type ApiErrorJson = Readonly<{
  error: Readonly<{ code: string; message: string; issues: readonly ApiIssueJson[] }>;
}>;

export type ContractParseResult<T> =
  | Readonly<{ kind: "valid"; value: T }>
  | Readonly<{ kind: "invalid"; issues: readonly ApiIssueJson[] }>;

const RECIPE_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const MEAL_TYPES: ReadonlySet<string> = new Set(RECIPE_MEAL_TYPES);
const RECIPE_FIELDS = [
  "id",
  "name",
  "meal_types",
  "customer_constraint_tags",
  "within_meal_tags",
  "between_day_tags",
] as const;
const UPDATE_FIELDS = RECIPE_FIELDS.filter((field) => field !== "id");

export function parseCreateRecipeRequest(value: unknown): ContractParseResult<RecipeJson> {
  const parsed = parseRecipe(value, true);
  return parsed.kind === "invalid" ? parsed : { kind: "valid", value: parsed.value as RecipeJson };
}

export function parseUpdateRecipeRequest(value: unknown): ContractParseResult<RecipeUpdateJson> {
  const parsed = parseRecipe(value, false);
  return parsed.kind === "invalid"
    ? parsed
    : { kind: "valid", value: parsed.value as RecipeUpdateJson };
}

export function parseRecipeListResponse(
  value: unknown,
): ContractParseResult<RecipeListResponseJson> {
  const outer = parseRecord(value, ["recipes"]);
  if (outer.kind === "invalid") return outer;
  if (!Array.isArray(outer.value.recipes)) {
    return invalid([typeIssue("/recipes", "an array")]);
  }

  const recipes: RecipeJson[] = [];
  const issues: ApiIssueJson[] = [];
  for (const [index, item] of outer.value.recipes.entries()) {
    const parsed = parseRecipe(item, true);
    if (parsed.kind === "valid") recipes.push(parsed.value as RecipeJson);
    else issues.push(...prefixIssues(`/recipes/${index}`, parsed.issues));
  }
  return issues.length > 0 ? invalid(issues) : valid({ recipes });
}

export function parseRecipeMutationResponse(
  value: unknown,
): ContractParseResult<RecipeMutationResponseJson> {
  const outer = parseRecord(value, ["recipe"]);
  if (outer.kind === "invalid") return outer;
  const recipe = parseRecipe(outer.value.recipe, true);
  return recipe.kind === "invalid"
    ? invalid(prefixIssues("/recipe", recipe.issues))
    : valid({ recipe: recipe.value as RecipeJson });
}

export function parseApiErrorResponse(value: unknown): ContractParseResult<ApiErrorJson> {
  const outer = parseRecord(value, ["error"]);
  if (outer.kind === "invalid") return outer;
  const error = parseRecord(outer.value.error, ["code", "message", "issues"], "/error");
  if (error.kind === "invalid") return error;
  const issues: ApiIssueJson[] = [];
  if (typeof error.value.code !== "string") issues.push(typeIssue("/error/code", "a string"));
  if (typeof error.value.message !== "string") {
    issues.push(typeIssue("/error/message", "a string"));
  }
  if (!Array.isArray(error.value.issues)) {
    issues.push(typeIssue("/error/issues", "an array"));
  } else {
    for (const [index, item] of error.value.issues.entries()) {
      const parsed = parseIssue(item, `/error/issues/${index}`);
      if (parsed.kind === "valid") continue;
      issues.push(...parsed.issues);
    }
  }
  return issues.length > 0 ? invalid(issues) : valid(value as ApiErrorJson);
}

function parseRecipe(
  value: unknown,
  withIdentifier: boolean,
): ContractParseResult<RecipeJson | RecipeUpdateJson> {
  const fields = withIdentifier ? RECIPE_FIELDS : UPDATE_FIELDS;
  const record = parseRecord(value, fields);
  if (record.kind === "invalid") return record;

  const issues: ApiIssueJson[] = [];
  if (withIdentifier) {
    if (typeof record.value.id !== "string") issues.push(typeIssue("/id", "a string"));
    else if (!RECIPE_ID.test(record.value.id)) {
      issues.push({
        path: "/id",
        code: "invalid_format",
        message: "Recipe identifiers must be canonical lowercase UUID v4 values.",
      });
    }
  }
  if (typeof record.value.name !== "string") issues.push(typeIssue("/name", "a string"));

  const mealTypes = parseMealTypes(record.value.meal_types);
  if (mealTypes.kind === "invalid") issues.push(...mealTypes.issues);
  for (const field of [
    "customer_constraint_tags",
    "within_meal_tags",
    "between_day_tags",
  ] as const) {
    const tags = parseStringArray(record.value[field], `/${field}`);
    if (tags.kind === "invalid") issues.push(...tags.issues);
  }

  return issues.length > 0 ? invalid(issues) : valid(value as RecipeJson | RecipeUpdateJson);
}

function parseMealTypes(value: unknown): ContractParseResult<readonly RecipeMealTypeJson[]> {
  const strings = parseStringArray(value, "/meal_types");
  if (strings.kind === "invalid") return strings;
  const issues = strings.value.flatMap((mealType, index) =>
    MEAL_TYPES.has(mealType)
      ? []
      : [
          {
            path: `/meal_types/${index}`,
            code: "invalid_value",
            message: `"${mealType}" is not a Meal Type.`,
          },
        ],
  );
  return issues.length > 0
    ? invalid(issues)
    : valid(strings.value as readonly RecipeMealTypeJson[]);
}

function parseStringArray(value: unknown, path: string): ContractParseResult<readonly string[]> {
  if (!Array.isArray(value)) return invalid([typeIssue(path, "an array")]);
  const issues = value.flatMap((item, index) =>
    typeof item === "string" ? [] : [typeIssue(`${path}/${index}`, "a string")],
  );
  return issues.length > 0 ? invalid(issues) : valid(value as string[]);
}

function parseIssue(value: unknown, path: string): ContractParseResult<ApiIssueJson> {
  const record = parseRecord(value, ["path", "code", "message"], path);
  if (record.kind === "invalid") return record;
  const issues: ApiIssueJson[] = [];
  for (const field of ["path", "code", "message"] as const) {
    if (typeof record.value[field] !== "string") {
      issues.push(typeIssue(`${path}/${field}`, "a string"));
    }
  }
  return issues.length > 0 ? invalid(issues) : valid(value as ApiIssueJson);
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
