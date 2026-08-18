import {
  type ApiErrorJson,
  parseApiErrorResponse,
  parseRecipeListResponse,
  parseRecipeMutationResponse,
  type RecipeJson,
  type RecipeUpdateJson,
} from "@lodya/api-contracts";

export type RecipeWriteResult =
  | Readonly<{ kind: "success"; recipe: RecipeJson }>
  | Readonly<{ kind: "error"; error: ApiErrorJson["error"] }>;

export interface RecipeApiClient {
  listRecipes(): Promise<readonly RecipeJson[]>;
  createRecipe(recipe: RecipeJson): Promise<RecipeWriteResult>;
  updateRecipe(id: string, recipe: RecipeUpdateJson): Promise<RecipeWriteResult>;
}

export class RecipeApiClientError extends Error {
  readonly code = "INVALID_API_RESPONSE";

  constructor(message = "The Recipe API returned an invalid response.") {
    super(message);
    this.name = "RecipeApiClientError";
  }
}

export class RecipeApiResponseError extends Error {
  constructor(readonly error: ApiErrorJson["error"]) {
    super(error.message);
    this.name = "RecipeApiResponseError";
  }
}

export function createRecipeApiClient(
  fetchValue: typeof fetch = globalThis.fetch,
  baseUrl = "",
): RecipeApiClient {
  const base = baseUrl.endsWith("/") ? baseUrl.slice(0, -1) : baseUrl;

  return {
    async listRecipes() {
      const response = await fetchValue(`${base}/api/recipes`);
      const value = await readJson(response);
      if (!response.ok) throw new RecipeApiResponseError(errorFromResponse(value).error);
      const parsed = parseRecipeListResponse(value);
      if (parsed.kind === "invalid") throw new RecipeApiClientError();
      return parsed.value.recipes;
    },

    async createRecipe(recipe) {
      return writeRecipe(fetchValue, `${base}/api/recipes`, "POST", recipe);
    },

    async updateRecipe(id, recipe) {
      return writeRecipe(
        fetchValue,
        `${base}/api/recipes/${encodeURIComponent(id)}`,
        "PUT",
        recipe,
      );
    },
  };
}

async function writeRecipe(
  fetchValue: typeof fetch,
  url: string,
  method: "POST" | "PUT",
  recipe: RecipeJson | RecipeUpdateJson,
): Promise<RecipeWriteResult> {
  const response = await fetchValue(url, {
    method,
    headers: { "content-type": "application/json" },
    body: JSON.stringify(recipe),
  });
  const value = await readJson(response);
  if (!response.ok) return { kind: "error", error: errorFromResponse(value).error };
  const parsed = parseRecipeMutationResponse(value);
  if (parsed.kind === "invalid") throw new RecipeApiClientError();
  return { kind: "success", recipe: parsed.value.recipe };
}

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    throw new RecipeApiClientError();
  }
}

function errorFromResponse(value: unknown): ApiErrorJson {
  const parsed = parseApiErrorResponse(value);
  if (parsed.kind === "invalid") throw new RecipeApiClientError();
  return parsed.value;
}
