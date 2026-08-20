import type { IncomingMessage, RequestListener, ServerResponse } from "node:http";
import {
  type ApiErrorJson,
  type ApiIssueJson,
  parseGenerateKitchenPlanRequest,
  parseReplaceKitchenPlanRequest,
} from "@lodya/api-contracts";
import type {
  GenerateAndStoreKitchenPlanResult,
  KitchenPlanUseCases,
  PlanningScopeBuildResult,
  ReplaceKitchenPlanResult,
} from "@lodya/application";

import {
  planRevisionToJson,
  replacementJsonToCandidate,
  storedPlanToJson,
} from "./kitchen-plan-mapping.js";

const MAX_BODY_BYTES = 1_048_576;

export function createKitchenPlanHttpHandler(useCases: KitchenPlanUseCases): RequestListener {
  return (request, response) => {
    routeRequest(request, response, useCases).catch(() => {
      sendError(
        response,
        500,
        "INTERNAL_ERROR",
        "The Kitchen Plan request could not be completed.",
      );
    });
  };
}

async function routeRequest(
  request: IncomingMessage,
  response: ServerResponse,
  useCases: KitchenPlanUseCases,
): Promise<void> {
  const pathname = new URL(request.url ?? "/", "http://lodya.local").pathname;
  if (pathname === "/api/kitchen-plans") {
    if (request.method !== "POST") return methodNotAllowed(response);
    return generatePlan(request, response, useCases);
  }
  const historyMatch = /^\/api\/kitchen-plans\/([^/]+)\/revisions$/.exec(pathname);
  if (historyMatch !== null) {
    if (request.method !== "GET") return methodNotAllowed(response);
    return readHistory(response, useCases, decodeURIComponent(historyMatch[1] ?? ""));
  }
  const currentMatch = /^\/api\/kitchen-plans\/([^/]+)$/.exec(pathname);
  if (currentMatch !== null) {
    const serviceDate = decodeURIComponent(currentMatch[1] ?? "");
    if (request.method === "GET") return readCurrent(response, useCases, serviceDate);
    if (request.method === "PUT") return replacePlan(request, response, useCases, serviceDate);
    return methodNotAllowed(response);
  }
  return sendError(response, 404, "ROUTE_NOT_FOUND", "The requested local route was not found.");
}

async function generatePlan(
  request: IncomingMessage,
  response: ServerResponse,
  useCases: KitchenPlanUseCases,
): Promise<void> {
  const body = await readJsonBody(request);
  if (handleBodyFailure(body, response)) return;
  const contract = parseGenerateKitchenPlanRequest(body.value);
  if (contract.kind === "invalid") return invalidRequest(response, contract.issues);
  const result = await useCases.generateAndStoreKitchenPlan({
    serviceDate: contract.value.service_date,
    searchBudget: {
      maximumExploredNodes: contract.value.search_budget.maximum_explored_nodes,
    },
  });
  if (result.kind === "success") {
    return sendJson(response, 201, { stored_plan: storedPlanToJson(result.storedPlan) });
  }
  return sendGenerationFailure(response, result);
}

async function readCurrent(
  response: ServerResponse,
  useCases: KitchenPlanUseCases,
  serviceDate: string,
): Promise<void> {
  const result = await useCases.getKitchenPlan({ serviceDate });
  if (result.kind === "validation") return invalidPath(response, result.issues);
  if (result.kind === "not_found") return planNotFound(response, serviceDate);
  sendJson(response, 200, { stored_plan: storedPlanToJson(result.storedPlan) });
}

async function readHistory(
  response: ServerResponse,
  useCases: KitchenPlanUseCases,
  serviceDate: string,
): Promise<void> {
  const result = await useCases.getKitchenPlanHistory({ serviceDate });
  if (result.kind === "validation") return invalidPath(response, result.issues);
  if (result.kind === "not_found") return planNotFound(response, serviceDate);
  sendJson(response, 200, { revisions: result.revisions.map(planRevisionToJson) });
}

async function replacePlan(
  request: IncomingMessage,
  response: ServerResponse,
  useCases: KitchenPlanUseCases,
  serviceDate: string,
): Promise<void> {
  const body = await readJsonBody(request);
  if (handleBodyFailure(body, response)) return;
  const contract = parseReplaceKitchenPlanRequest(body.value);
  if (contract.kind === "invalid") return invalidRequest(response, contract.issues);
  const result = await useCases.replaceKitchenPlan({
    serviceDate,
    ...replacementJsonToCandidate(contract.value),
  });
  if (result.kind === "success") {
    return sendJson(response, 200, { stored_plan: storedPlanToJson(result.storedPlan) });
  }
  return sendReplacementFailure(response, result);
}

function sendGenerationFailure(
  response: ServerResponse,
  result: Exclude<GenerateAndStoreKitchenPlanResult, Readonly<{ kind: "success" }>>,
): undefined {
  if (result.kind === "validation") return invalidPath(response, result.issues);
  if (result.kind === "date_conflict") {
    return sendError(
      response,
      409,
      "KITCHEN_PLAN_DATE_CONFLICT",
      `A Kitchen Plan already exists for "${result.serviceDate}".`,
    );
  }
  if (result.kind === "infeasible") {
    return sendError(
      response,
      422,
      "KITCHEN_PLAN_INFEASIBLE",
      "No complete Kitchen Day Plan satisfies the current constraints.",
    );
  }
  if (result.kind === "search_budget_exceeded") {
    return sendError(
      response,
      422,
      "SEARCH_BUDGET_EXCEEDED",
      "The Search Budget was exhausted before optimality could be proven.",
    );
  }
  sendScopeFailure(response, result as ScopeFailure);
  return undefined;
}

function sendReplacementFailure(
  response: ServerResponse,
  result: Exclude<ReplaceKitchenPlanResult, Readonly<{ kind: "success" }>>,
): undefined {
  if (result.kind === "revision_validation") {
    if (result.issues.some((issue) => issue.code === "invalid_service_date")) {
      return invalidPath(response, result.issues);
    }
    if (
      !result.issues.some((issue) => issue.path === "/reason") &&
      result.issues.some((issue) => issue.path.startsWith("/kitchen_day_plan"))
    ) {
      return sendError(
        response,
        422,
        "INVALID_KITCHEN_DAY_PLAN",
        "Kitchen Day Plan is invalid.",
        result.issues,
      );
    }
    return sendError(
      response,
      422,
      "INVALID_PLAN_REVISION",
      "Plan Revision is invalid.",
      result.issues,
    );
  }
  if (result.kind === "plan_validation") {
    return sendError(
      response,
      422,
      "INVALID_KITCHEN_DAY_PLAN",
      "Kitchen Day Plan is invalid.",
      result.issues.map((issue) => ({ ...issue, path: `/kitchen_day_plan${issue.path}` })),
    );
  }
  if (result.kind === "not_found") return planNotFound(response, result.serviceDate);
  if (result.kind === "revision_conflict") {
    return sendError(
      response,
      409,
      "KITCHEN_PLAN_REVISION_CONFLICT",
      "The current Plan Revision changed before replacement.",
    );
  }
  sendScopeFailure(response, result as ScopeFailure);
  return undefined;
}

function sendScopeFailure(response: ServerResponse, result: ScopeFailure): undefined {
  if (result.kind === "customer_not_found") {
    return sendError(
      response,
      404,
      "CUSTOMER_NOT_FOUND",
      `Customer "${result.customerId}" was not found.`,
    );
  }
  if (result.kind === "plan_template_not_found") {
    return sendError(
      response,
      404,
      "PLAN_TEMPLATE_NOT_FOUND",
      `Plan Template "${result.planTemplateId}" was not found.`,
    );
  }
  if (result.kind === "recipe_not_found") {
    return sendError(
      response,
      404,
      "RECIPE_NOT_FOUND",
      `Recipe "${result.recipeId}" was not found.`,
      [
        {
          path: result.path,
          code: "recipe_not_found",
          message: `Recipe "${result.recipeId}" was not found.`,
        },
      ],
    );
  }
  if (result.kind === "prior_customer_menu_invalid") {
    return sendError(
      response,
      422,
      "PRIOR_CUSTOMER_MENU_INVALID",
      "The prior Customer Menu is invalid.",
      result.issues,
    );
  }
  invalidPath(response, result.issues);
  return undefined;
}

type ScopeFailure = Exclude<PlanningScopeBuildResult, Readonly<{ kind: "success" }>>;

function invalidPath(response: ServerResponse, issues: readonly ApiIssueJson[]): undefined {
  sendError(response, 400, "INVALID_REQUEST", "The Kitchen Plan request is invalid.", issues);
  return undefined;
}

function invalidRequest(response: ServerResponse, issues: readonly ApiIssueJson[]): undefined {
  sendError(
    response,
    400,
    "INVALID_REQUEST",
    "Request body does not match the Kitchen Plan contract.",
    issues,
  );
  return undefined;
}

function planNotFound(response: ServerResponse, serviceDate: string): undefined {
  sendError(
    response,
    404,
    "KITCHEN_PLAN_NOT_FOUND",
    `Kitchen Plan for "${serviceDate}" was not found.`,
  );
  return undefined;
}

function methodNotAllowed(response: ServerResponse): undefined {
  sendError(
    response,
    405,
    "METHOD_NOT_ALLOWED",
    "The Kitchen Plan route does not allow this method.",
  );
  return undefined;
}

type JsonBodyResult =
  | Readonly<{ kind: "valid"; value: unknown }>
  | Readonly<{ kind: "invalid_json" }>
  | Readonly<{ kind: "too_large" }>;

async function readJsonBody(request: IncomingMessage): Promise<JsonBodyResult> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += buffer.byteLength;
    if (size > MAX_BODY_BYTES) return { kind: "too_large" };
    chunks.push(buffer);
  }
  try {
    return { kind: "valid", value: JSON.parse(Buffer.concat(chunks).toString("utf8")) };
  } catch {
    return { kind: "invalid_json" };
  }
}

function handleBodyFailure(
  body: JsonBodyResult,
  response: ServerResponse,
): body is Exclude<JsonBodyResult, Readonly<{ kind: "valid"; value: unknown }>> {
  if (body.kind === "invalid_json") {
    sendError(response, 400, "INVALID_JSON", "Request body must contain valid JSON.");
    return true;
  }
  if (body.kind === "too_large") {
    sendError(response, 400, "INVALID_REQUEST", "Request body exceeds the local limit.");
    return true;
  }
  return false;
}

function sendError(
  response: ServerResponse,
  status: number,
  code: string,
  message: string,
  issues: readonly ApiIssueJson[] = [],
): undefined {
  const body: ApiErrorJson = { error: { code, message, issues } };
  sendJson(response, status, body);
  return undefined;
}

function sendJson(response: ServerResponse, status: number, value: unknown): undefined {
  if (response.headersSent) return undefined;
  response.writeHead(status, { "content-type": "application/json; charset=utf-8" });
  response.end(JSON.stringify(value));
  return undefined;
}
