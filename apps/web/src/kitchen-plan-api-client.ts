import {
  type ApiErrorJson,
  type CustomerJson,
  type KitchenDayPlanJson,
  type PlanRevisionJson,
  parseApiErrorResponse,
  parseCustomerListResponse,
  parsePlanRevisionHistoryResponse,
  parseRecipeListResponse,
  parseStoredPlanResponse,
  type RecipeJson,
  type StoredPlanJson,
} from "@lodya/api-contracts";

export type KitchenPlanWriteResult =
  | Readonly<{ kind: "success"; storedPlan: StoredPlanJson }>
  | Readonly<{ kind: "error"; error: ApiErrorJson["error"] }>;

export interface KitchenPlanApiClient {
  getKitchenPlan(serviceDate: string): Promise<StoredPlanJson | null>;
  listRevisions(serviceDate: string): Promise<readonly PlanRevisionJson[]>;
  generateKitchenPlan(
    serviceDate: string,
    maximumExploredNodes: number,
  ): Promise<KitchenPlanWriteResult>;
  replaceKitchenPlan(
    serviceDate: string,
    currentRevisionId: string,
    reason: string,
    kitchenDayPlan: KitchenDayPlanJson,
  ): Promise<KitchenPlanWriteResult>;
  listRecipes(): Promise<readonly RecipeJson[]>;
  listCustomers(): Promise<readonly CustomerJson[]>;
}

export class KitchenPlanApiClientError extends Error {
  readonly code = "INVALID_API_RESPONSE";

  constructor() {
    super("The Kitchen Plan API returned an invalid response.");
    this.name = "KitchenPlanApiClientError";
  }
}

export class KitchenPlanApiResponseError extends Error {
  constructor(readonly error: ApiErrorJson["error"]) {
    super(error.message);
    this.name = "KitchenPlanApiResponseError";
  }
}

export function createKitchenPlanApiClient(
  fetchValue: typeof fetch = globalThis.fetch,
  baseUrl = "",
): KitchenPlanApiClient {
  const base = baseUrl.endsWith("/") ? baseUrl.slice(0, -1) : baseUrl;
  return {
    async getKitchenPlan(serviceDate) {
      const response = await fetchValue(
        `${base}/api/kitchen-plans/${encodeURIComponent(serviceDate)}`,
      );
      const value = await readJson(response);
      if (!response.ok) {
        const error = errorFromResponse(value).error;
        if (response.status === 404 && error.code === "KITCHEN_PLAN_NOT_FOUND") return null;
        throw new KitchenPlanApiResponseError(error);
      }
      const parsed = parseStoredPlanResponse(value);
      if (parsed.kind === "invalid") throw new KitchenPlanApiClientError();
      return parsed.value.stored_plan;
    },
    async listRevisions(serviceDate) {
      const response = await fetchValue(
        `${base}/api/kitchen-plans/${encodeURIComponent(serviceDate)}/revisions`,
      );
      const value = await readJson(response);
      if (!response.ok) {
        const error = errorFromResponse(value).error;
        if (response.status === 404 && error.code === "KITCHEN_PLAN_NOT_FOUND") return [];
        throw new KitchenPlanApiResponseError(error);
      }
      const parsed = parsePlanRevisionHistoryResponse(value);
      if (parsed.kind === "invalid") throw new KitchenPlanApiClientError();
      return parsed.value.revisions;
    },
    async generateKitchenPlan(serviceDate, maximumExploredNodes) {
      return write(fetchValue, `${base}/api/kitchen-plans`, "POST", {
        service_date: serviceDate,
        search_budget: { maximum_explored_nodes: maximumExploredNodes },
      });
    },
    async replaceKitchenPlan(serviceDate, currentRevisionId, reason, kitchenDayPlan) {
      return write(
        fetchValue,
        `${base}/api/kitchen-plans/${encodeURIComponent(serviceDate)}`,
        "PUT",
        {
          current_revision_id: currentRevisionId,
          reason,
          kitchen_day_plan: kitchenDayPlan,
        },
      );
    },
    async listRecipes() {
      return readList(fetchValue, `${base}/api/recipes`, parseRecipeListResponse, "recipes");
    },
    async listCustomers() {
      return readList(fetchValue, `${base}/api/customers`, parseCustomerListResponse, "customers");
    },
  };
}

async function write(
  fetchValue: typeof fetch,
  url: string,
  method: "POST" | "PUT",
  body: unknown,
): Promise<KitchenPlanWriteResult> {
  const response = await fetchValue(url, {
    method,
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const value = await readJson(response);
  if (!response.ok) return { kind: "error", error: errorFromResponse(value).error };
  const parsed = parseStoredPlanResponse(value);
  if (parsed.kind === "invalid") throw new KitchenPlanApiClientError();
  return { kind: "success", storedPlan: parsed.value.stored_plan };
}

async function readList<K extends string, T>(
  fetchValue: typeof fetch,
  url: string,
  parse: (
    value: unknown,
  ) =>
    | Readonly<{ kind: "valid"; value: Readonly<Record<K, readonly T[]>> }>
    | Readonly<{ kind: "invalid" }>,
  key: K,
): Promise<readonly T[]> {
  const response = await fetchValue(url);
  const value = await readJson(response);
  if (!response.ok) throw new KitchenPlanApiResponseError(errorFromResponse(value).error);
  const parsed = parse(value);
  if (parsed.kind === "invalid") throw new KitchenPlanApiClientError();
  return parsed.value[key];
}

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    throw new KitchenPlanApiClientError();
  }
}

function errorFromResponse(value: unknown): ApiErrorJson {
  const parsed = parseApiErrorResponse(value);
  if (parsed.kind === "invalid") throw new KitchenPlanApiClientError();
  return parsed.value;
}
