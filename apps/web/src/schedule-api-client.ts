import {
  type ApiErrorJson,
  type CustomerJson,
  type PlanTemplateJson,
  type PlanTemplateUpdateJson,
  type RecipeJson,
  type SubscriptionJson,
  type SubscriptionUpdateJson,
  parseApiErrorResponse,
  parseCustomerListResponse,
  parsePlanTemplateListResponse,
  parsePlanTemplateMutationResponse,
  parseRecipeListResponse,
  parseSubscriptionListResponse,
  parseSubscriptionMutationResponse,
} from "@lodya/api-contracts";

export type PlanTemplateWriteResult =
  | Readonly<{ kind: "success"; planTemplate: PlanTemplateJson }>
  | Readonly<{ kind: "error"; error: ApiErrorJson["error"] }>;

export type SubscriptionWriteResult =
  | Readonly<{ kind: "success"; subscription: SubscriptionJson }>
  | Readonly<{ kind: "error"; error: ApiErrorJson["error"] }>;

export interface ScheduleApiClient {
  listPlanTemplates(): Promise<readonly PlanTemplateJson[]>;
  createPlanTemplate(planTemplate: PlanTemplateJson): Promise<PlanTemplateWriteResult>;
  updatePlanTemplate(
    id: string,
    planTemplate: PlanTemplateUpdateJson,
  ): Promise<PlanTemplateWriteResult>;
  listSubscriptions(): Promise<readonly SubscriptionJson[]>;
  createSubscription(subscription: SubscriptionJson): Promise<SubscriptionWriteResult>;
  updateSubscription(
    id: string,
    subscription: SubscriptionUpdateJson,
  ): Promise<SubscriptionWriteResult>;
  listRecipes(): Promise<readonly RecipeJson[]>;
  listCustomers(): Promise<readonly CustomerJson[]>;
}

export class ScheduleApiClientError extends Error {
  readonly code = "INVALID_API_RESPONSE";

  constructor() {
    super("The Schedule API returned an invalid response.");
    this.name = "ScheduleApiClientError";
  }
}

export class ScheduleApiResponseError extends Error {
  constructor(readonly error: ApiErrorJson["error"]) {
    super(error.message);
    this.name = "ScheduleApiResponseError";
  }
}

export function createScheduleApiClient(
  fetchValue: typeof fetch = globalThis.fetch,
  baseUrl = "",
): ScheduleApiClient {
  const base = baseUrl.endsWith("/") ? baseUrl.slice(0, -1) : baseUrl;
  return {
    async listPlanTemplates() {
      return readList(
        fetchValue,
        `${base}/api/plan-templates`,
        parsePlanTemplateListResponse,
        "plan_templates",
      );
    },
    async createPlanTemplate(planTemplate) {
      return writePlanTemplate(fetchValue, `${base}/api/plan-templates`, "POST", planTemplate);
    },
    async updatePlanTemplate(id, planTemplate) {
      return writePlanTemplate(
        fetchValue,
        `${base}/api/plan-templates/${encodeURIComponent(id)}`,
        "PUT",
        planTemplate,
      );
    },
    async listSubscriptions() {
      return readList(
        fetchValue,
        `${base}/api/subscriptions`,
        parseSubscriptionListResponse,
        "subscriptions",
      );
    },
    async createSubscription(subscription) {
      return writeSubscription(fetchValue, `${base}/api/subscriptions`, "POST", subscription);
    },
    async updateSubscription(id, subscription) {
      return writeSubscription(
        fetchValue,
        `${base}/api/subscriptions/${encodeURIComponent(id)}`,
        "PUT",
        subscription,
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
  if (!response.ok) throw new ScheduleApiResponseError(errorFromResponse(value).error);
  const parsed = parse(value);
  if (parsed.kind === "invalid") throw new ScheduleApiClientError();
  return parsed.value[key];
}

async function writePlanTemplate(
  fetchValue: typeof fetch,
  url: string,
  method: "POST" | "PUT",
  planTemplate: PlanTemplateJson | PlanTemplateUpdateJson,
): Promise<PlanTemplateWriteResult> {
  const response = await write(fetchValue, url, method, planTemplate);
  if (!response.response.ok)
    return { kind: "error", error: errorFromResponse(response.value).error };
  const parsed = parsePlanTemplateMutationResponse(response.value);
  if (parsed.kind === "invalid") throw new ScheduleApiClientError();
  return { kind: "success", planTemplate: parsed.value.plan_template };
}

async function writeSubscription(
  fetchValue: typeof fetch,
  url: string,
  method: "POST" | "PUT",
  subscription: SubscriptionJson | SubscriptionUpdateJson,
): Promise<SubscriptionWriteResult> {
  const response = await write(fetchValue, url, method, subscription);
  if (!response.response.ok)
    return { kind: "error", error: errorFromResponse(response.value).error };
  const parsed = parseSubscriptionMutationResponse(response.value);
  if (parsed.kind === "invalid") throw new ScheduleApiClientError();
  return { kind: "success", subscription: parsed.value.subscription };
}

async function write(
  fetchValue: typeof fetch,
  url: string,
  method: "POST" | "PUT",
  body: unknown,
): Promise<Readonly<{ response: Response; value: unknown }>> {
  const response = await fetchValue(url, {
    method,
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  return { response, value: await readJson(response) };
}

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    throw new ScheduleApiClientError();
  }
}

function errorFromResponse(value: unknown): ApiErrorJson {
  const parsed = parseApiErrorResponse(value);
  if (parsed.kind === "invalid") throw new ScheduleApiClientError();
  return parsed.value;
}
