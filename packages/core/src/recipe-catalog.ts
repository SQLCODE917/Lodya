import { queuedWriteContract } from "./queued-write.js";
import {
  contractFailure,
  parseResponseStatus,
  type ContractParseResult,
  type FirstPartyNetworkContract,
  type WireResponse,
} from "./network-contract.js";
import type { Recipe, RecipeComponent } from "./recipe-seed.js";

export type RecipeCatalogWarningCode = "MISSING_CHINESE_NAME" | "MISSING_ENGLISH_NAME";

export type RecipeCatalogWarning = Readonly<{
  code: RecipeCatalogWarningCode;
  recipeKey: string;
  message: string;
}>;

export type RecipeCatalogSnapshot = Readonly<{
  recipes: readonly Recipe[];
  warnings: readonly RecipeCatalogWarning[];
}>;

export type RecipeUpdateDiagnostic = Readonly<{
  code: "COMPONENT_SET_CHANGED" | "RECIPE_NAME_REQUIRED";
  field: "components" | "recipeName";
  message: string;
}>;

export type UpdateRecipeResult =
  | Readonly<{
      outcome: "updated";
      recipe: Recipe;
      warnings: readonly RecipeCatalogWarning[];
    }>
  | Readonly<{
      outcome: "invalid";
      diagnostics: readonly RecipeUpdateDiagnostic[];
    }>
  | Readonly<{
      outcome: "not_found";
      recipeKey: string;
    }>;

export interface RecipeCatalogPort {
  list(): Promise<readonly Recipe[]> | readonly Recipe[];
  find(recipeKey: string): Promise<Recipe | null> | Recipe | null;
  replace(recipe: Recipe): Promise<void> | void;
}

export const COMPONENT_TEXT_FIELDS = [
  "chineseDishName",
  "rawIngredient",
  "rawAmount",
  "cookedIngredient",
  "cookedAmount",
  "chineseNote",
  "englishDishName",
  "englishRawIngredient",
  "englishAmount",
  "englishNote",
] as const satisfies readonly (keyof RecipeComponent)[];

const RECIPE_FIELDS = [
  "sourceKey",
  "chineseName",
  "englishName",
  "firstSourceRow",
  "components",
] as const;

function cleanText(value: string | null): string | null {
  return value !== null && value.trim().length === 0 ? null : value;
}

function normalizeComponent(component: RecipeComponent): RecipeComponent {
  const normalized: Record<string, string | number | null> = {
    sourceRow: component.sourceRow,
  };
  for (const field of COMPONENT_TEXT_FIELDS) normalized[field] = cleanText(component[field]);
  return normalized as RecipeComponent;
}

function normalizeRecipe(recipe: Recipe): Recipe {
  return {
    ...recipe,
    chineseName: cleanText(recipe.chineseName),
    englishName: cleanText(recipe.englishName),
    components: recipe.components
      .map(normalizeComponent)
      .sort((left, right) => left.sourceRow - right.sourceRow),
  };
}

export function editRecipeCell(
  recipe: Recipe,
  sourceRow: number | null,
  field: Exclude<keyof RecipeComponent, "sourceRow">,
  value: string,
): Recipe {
  const text = cleanText(value);
  if (field === "chineseDishName" || field === "englishDishName") {
    const nameField = field === "chineseDishName" ? "chineseName" : "englishName";
    if (recipe[nameField] === text) return recipe;
    return {
      ...recipe,
      [nameField]: text,
      components: recipe.components.map((component) => ({ ...component, [field]: text })),
    };
  }
  const component = recipe.components.find((candidate) => candidate.sourceRow === sourceRow);
  if (component === undefined || component[field] === text) return recipe;
  return {
    ...recipe,
    components: recipe.components.map((candidate) =>
      candidate === component ? { ...component, [field]: text } : candidate,
    ),
  };
}

function orderRecipe(recipe: Recipe): Recipe {
  return {
    ...recipe,
    components: [...recipe.components].sort((left, right) => left.sourceRow - right.sourceRow),
  };
}

export function recipeWarnings(recipe: Recipe): readonly RecipeCatalogWarning[] {
  const warnings: RecipeCatalogWarning[] = [];
  if (recipe.chineseName === null) {
    warnings.push({
      code: "MISSING_CHINESE_NAME",
      recipeKey: recipe.sourceKey,
      message: `Recipe "${recipe.englishName}" has no Chinese name.`,
    });
  }
  if (recipe.englishName === null) {
    warnings.push({
      code: "MISSING_ENGLISH_NAME",
      recipeKey: recipe.sourceKey,
      message: `Recipe "${recipe.chineseName}" has no English name.`,
    });
  }
  return warnings;
}

export async function listRecipeCatalog(port: RecipeCatalogPort): Promise<RecipeCatalogSnapshot> {
  const recipes = (await port.list())
    .map(orderRecipe)
    .sort((left, right) => left.firstSourceRow - right.firstSourceRow);
  return { recipes, warnings: recipes.flatMap(recipeWarnings) };
}

export async function updateRecipeCatalog(
  candidate: Recipe,
  port: RecipeCatalogPort,
): Promise<UpdateRecipeResult> {
  const existing = await port.find(candidate.sourceKey);
  if (existing === null) return { outcome: "not_found", recipeKey: candidate.sourceKey };

  const recipe = normalizeRecipe(candidate);
  const diagnostics: RecipeUpdateDiagnostic[] = [];
  if (recipe.chineseName === null && recipe.englishName === null) {
    diagnostics.push({
      code: "RECIPE_NAME_REQUIRED",
      field: "recipeName",
      message: "A Recipe must contain a Chinese or English name.",
    });
  }
  const expectedRows = [...existing.components]
    .map(({ sourceRow }) => sourceRow)
    .sort((a, b) => a - b);
  const receivedRows = recipe.components.map(({ sourceRow }) => sourceRow);
  if (
    expectedRows.length !== receivedRows.length ||
    expectedRows.some((sourceRow, index) => sourceRow !== receivedRows[index])
  ) {
    diagnostics.push({
      code: "COMPONENT_SET_CHANGED",
      field: "components",
      message: "A Recipe edit must preserve every Recipe Component Source Row.",
    });
  }
  if (diagnostics.length > 0) return { outcome: "invalid", diagnostics };

  const stored: Recipe = {
    ...recipe,
    sourceKey: existing.sourceKey,
    firstSourceRow: existing.firstSourceRow,
    components: recipe.components.map((component) => ({
      ...component,
      chineseDishName:
        recipe.chineseName !== existing.chineseName
          ? recipe.chineseName
          : component.chineseDishName,
      englishDishName:
        recipe.englishName !== existing.englishName
          ? recipe.englishName
          : component.englishDishName,
    })),
  };
  await port.replace(stored);
  return { outcome: "updated", recipe: stored, warnings: recipeWarnings(stored) };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function hasExactKeys(value: Record<string, unknown>, keys: readonly string[]): boolean {
  const actual = Object.keys(value).sort();
  const expected = [...keys].sort();
  return actual.length === expected.length && actual.every((key, index) => key === expected[index]);
}

function isNullableString(value: unknown): value is string | null {
  return value === null || typeof value === "string";
}

export function isRecipeComponent(value: unknown): value is RecipeComponent {
  if (!isRecord(value)) return false;
  if (!hasExactKeys(value, ["sourceRow", ...COMPONENT_TEXT_FIELDS])) return false;
  if (!Number.isInteger(value.sourceRow) || (value.sourceRow as number) < 2) return false;
  return COMPONENT_TEXT_FIELDS.every((field) => isNullableString(value[field]));
}

export function isRecipe(value: unknown): value is Recipe {
  if (!isRecord(value) || !hasExactKeys(value, RECIPE_FIELDS)) return false;
  return (
    typeof value.sourceKey === "string" &&
    value.sourceKey.length > 0 &&
    isNullableString(value.chineseName) &&
    isNullableString(value.englishName) &&
    Number.isInteger(value.firstSourceRow) &&
    (value.firstSourceRow as number) >= 2 &&
    Array.isArray(value.components) &&
    value.components.every(isRecipeComponent)
  );
}

function isWarning(value: unknown): value is RecipeCatalogWarning {
  if (!isRecord(value) || !hasExactKeys(value, ["code", "recipeKey", "message"])) return false;
  return (
    (value.code === "MISSING_CHINESE_NAME" || value.code === "MISSING_ENGLISH_NAME") &&
    typeof value.recipeKey === "string" &&
    typeof value.message === "string"
  );
}

function isDiagnostic(value: unknown): value is RecipeUpdateDiagnostic {
  if (!isRecord(value) || !hasExactKeys(value, ["code", "field", "message"])) return false;
  return (
    ((value.code === "COMPONENT_SET_CHANGED" && value.field === "components") ||
      (value.code === "RECIPE_NAME_REQUIRED" && value.field === "recipeName")) &&
    typeof value.message === "string"
  );
}

function isSnapshot(value: unknown): value is RecipeCatalogSnapshot {
  return (
    isRecord(value) &&
    hasExactKeys(value, ["recipes", "warnings"]) &&
    Array.isArray(value.recipes) &&
    value.recipes.every(isRecipe) &&
    Array.isArray(value.warnings) &&
    value.warnings.every(isWarning)
  );
}

function isUpdateResult(value: unknown): value is UpdateRecipeResult {
  if (!isRecord(value) || typeof value.outcome !== "string") return false;
  if (value.outcome === "updated") {
    return (
      hasExactKeys(value, ["outcome", "recipe", "warnings"]) &&
      isRecipe(value.recipe) &&
      Array.isArray(value.warnings) &&
      value.warnings.every(isWarning)
    );
  }
  if (value.outcome === "invalid") {
    return (
      hasExactKeys(value, ["outcome", "diagnostics"]) &&
      Array.isArray(value.diagnostics) &&
      value.diagnostics.every(isDiagnostic)
    );
  }
  return (
    value.outcome === "not_found" &&
    hasExactKeys(value, ["outcome", "recipeKey"]) &&
    typeof value.recipeKey === "string"
  );
}

function parseJson(body: string, subject: string): ContractParseResult<unknown> {
  try {
    return { ok: true, value: JSON.parse(body) as unknown };
  } catch {
    return contractFailure("INVALID_JSON", `The ${subject} body must be valid JSON.`);
  }
}

function jsonResponse(status: number, value: unknown): WireResponse {
  return {
    status,
    headers: { "content-type": "application/json; charset=utf-8" },
    body: `${JSON.stringify(value)}\n`,
  };
}

function hasJsonContentType(headers: Readonly<Record<string, string>>): boolean {
  return Object.entries(headers).some(
    ([name, value]) =>
      name.toLowerCase() === "content-type" && value.toLowerCase().startsWith("application/json"),
  );
}

const LIST_PATH = "/api/recipes";
const LIST_METHODS = Object.freeze(["GET", "HEAD"]);

export const LIST_RECIPES_CONTRACT: FirstPartyNetworkContract<void, RecipeCatalogSnapshot> =
  Object.freeze({
    method: "GET",
    path: LIST_PATH,
    allowedMethods: LIST_METHODS,
    encodeRequest() {
      return { method: "GET", path: LIST_PATH, headers: { accept: "application/json" }, body: "" };
    },
    parseRequest(request) {
      if (request.path !== LIST_PATH)
        return contractFailure("ROUTE_NOT_FOUND", "The Recipe list path is invalid.");
      if (!LIST_METHODS.includes(request.method))
        return contractFailure("METHOD_NOT_ALLOWED", "The Recipe list method is invalid.");
      if (request.body.length > 0)
        return contractFailure("BODY_NOT_ALLOWED", "The Recipe list body must be empty.");
      return { ok: true, value: undefined };
    },
    encodeResponse(value) {
      return jsonResponse(200, value);
    },
    parseResponse(response) {
      const status = parseResponseStatus(response, [200]);
      if (!status.ok) return status;
      if (!hasJsonContentType(response.headers)) {
        return contractFailure("INVALID_RESPONSE", "The Recipe list response is invalid.");
      }
      const parsed = parseJson(response.body, "Recipe list response");
      if (!parsed.ok) return parsed;
      return isSnapshot(parsed.value)
        ? { ok: true, value: parsed.value }
        : contractFailure(
            "INVALID_RESPONSE",
            "The Recipe list response body has an invalid shape.",
          );
    },
  });

const UPDATE_PATH = "/api/recipes/update";

const RECORD_UPDATE_CONTRACT: FirstPartyNetworkContract<Recipe, UpdateRecipeResult> = Object.freeze(
  {
    method: "PUT",
    path: UPDATE_PATH,
    allowedMethods: Object.freeze(["PUT"]),
    encodeRequest(value) {
      return {
        method: "PUT",
        path: UPDATE_PATH,
        headers: { accept: "application/json", "content-type": "application/json; charset=utf-8" },
        body: JSON.stringify(value),
      };
    },
    parseRequest(request) {
      if (request.path !== UPDATE_PATH)
        return contractFailure("ROUTE_NOT_FOUND", "The Recipe update path is invalid.");
      if (request.method !== "PUT")
        return contractFailure("METHOD_NOT_ALLOWED", "The Recipe update method is invalid.");
      if (!hasJsonContentType(request.headers))
        return contractFailure(
          "INVALID_CONTENT_TYPE",
          "The Recipe update content type must be JSON.",
        );
      const parsed = parseJson(request.body, "Recipe update request");
      if (!parsed.ok) return parsed;
      return isRecipe(parsed.value)
        ? { ok: true, value: parsed.value }
        : contractFailure(
            "INVALID_REQUEST",
            "The Recipe update request body has an invalid shape.",
          );
    },
    encodeResponse(value) {
      return jsonResponse(
        value.outcome === "updated" ? 200 : value.outcome === "invalid" ? 422 : 404,
        value,
      );
    },
    parseResponse(response) {
      const status = parseResponseStatus(response, [200, 404, 422]);
      if (!status.ok) return status;
      if (!hasJsonContentType(response.headers)) {
        return contractFailure("INVALID_RESPONSE", "The Recipe update response is invalid.");
      }
      const parsed = parseJson(response.body, "Recipe update response");
      if (!parsed.ok) return parsed;
      if (!isUpdateResult(parsed.value))
        return contractFailure(
          "INVALID_RESPONSE",
          "The Recipe update response body has an invalid shape.",
        );
      const expectedStatus =
        parsed.value.outcome === "updated" ? 200 : parsed.value.outcome === "invalid" ? 422 : 404;
      return response.status === expectedStatus
        ? { ok: true, value: parsed.value }
        : contractFailure(
            "INVALID_RESPONSE",
            "The Recipe update status does not match its result.",
          );
    },
  },
);

export const UPDATE_RECIPE_CONTRACT = queuedWriteContract(RECORD_UPDATE_CONTRACT);
