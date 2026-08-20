import type { IncomingMessage, RequestListener, ServerResponse } from "node:http";
import {
  type ApiErrorJson,
  type ApiIssueJson,
  parseCreatePlanTemplateRequest,
  parseCreateSubscriptionRequest,
  parseUpdatePlanTemplateRequest,
  parseUpdateSubscriptionRequest,
} from "@lodya/api-contracts";
import type { PlanTemplateUseCases, SubscriptionUseCases } from "@lodya/application";
import { isPlanTemplateId, isSubscriptionId } from "@lodya/domain";

import {
  planTemplateJsonToCandidate,
  planTemplateToJson,
  planTemplateUpdateJsonToCandidate,
  subscriptionJsonToCandidate,
  subscriptionToJson,
  subscriptionUpdateJsonToCandidate,
} from "./schedule-mapping.js";

const MAX_BODY_BYTES = 1_048_576;

export function createScheduleHttpHandler(
  planTemplateUseCases: PlanTemplateUseCases,
  subscriptionUseCases: SubscriptionUseCases,
): RequestListener {
  return (request, response) => {
    routeRequest(request, response, planTemplateUseCases, subscriptionUseCases).catch(() => {
      sendError(response, 500, "INTERNAL_ERROR", "The Schedule request could not be completed.");
    });
  };
}

async function routeRequest(
  request: IncomingMessage,
  response: ServerResponse,
  planTemplateUseCases: PlanTemplateUseCases,
  subscriptionUseCases: SubscriptionUseCases,
): Promise<void> {
  const pathname = new URL(request.url ?? "/", "http://lodya.local").pathname;
  if (pathname === "/api/plan-templates") {
    if (request.method === "GET") return listPlanTemplates(response, planTemplateUseCases);
    if (request.method === "POST") {
      return createPlanTemplate(request, response, planTemplateUseCases);
    }
    return methodNotAllowed(response, "Plan Template");
  }
  const planTemplateMatch = /^\/api\/plan-templates\/([^/]+)$/.exec(pathname);
  if (planTemplateMatch !== null) {
    if (request.method !== "PUT") return methodNotAllowed(response, "Plan Template");
    return updatePlanTemplate(
      request,
      response,
      planTemplateUseCases,
      decodeURIComponent(planTemplateMatch[1] ?? ""),
    );
  }
  if (pathname === "/api/subscriptions") {
    if (request.method === "GET") return listSubscriptions(response, subscriptionUseCases);
    if (request.method === "POST") {
      return createSubscription(request, response, subscriptionUseCases);
    }
    return methodNotAllowed(response, "Subscription");
  }
  const subscriptionMatch = /^\/api\/subscriptions\/([^/]+)$/.exec(pathname);
  if (subscriptionMatch !== null) {
    if (request.method !== "PUT") return methodNotAllowed(response, "Subscription");
    return updateSubscription(
      request,
      response,
      subscriptionUseCases,
      decodeURIComponent(subscriptionMatch[1] ?? ""),
    );
  }
  return sendError(response, 404, "ROUTE_NOT_FOUND", "The requested local route was not found.");
}

async function listPlanTemplates(
  response: ServerResponse,
  useCases: PlanTemplateUseCases,
): Promise<void> {
  const result = await useCases.listPlanTemplates();
  sendJson(response, 200, {
    plan_templates: result.planTemplates.map(planTemplateToJson),
  });
}

async function createPlanTemplate(
  request: IncomingMessage,
  response: ServerResponse,
  useCases: PlanTemplateUseCases,
): Promise<void> {
  const body = await readJsonBody(request);
  if (handleBodyFailure(body, response)) return;
  const contract = parseCreatePlanTemplateRequest(body.value);
  if (contract.kind === "invalid") {
    return invalidRequest(response, "Plan Template", contract.issues);
  }
  const result = await useCases.createPlanTemplate(planTemplateJsonToCandidate(contract.value));
  if (result.kind === "validation") return invalidPlanTemplate(response, result.issues);
  if (result.kind === "conflict") {
    return sendError(
      response,
      409,
      "PLAN_TEMPLATE_ID_CONFLICT",
      `A Plan Template with identifier "${result.id}" already exists.`,
    );
  }
  if (result.kind === "recipe_not_found") {
    return sendError(
      response,
      404,
      "RECIPE_NOT_FOUND",
      `Recipe "${result.recipeId}" was not found.`,
    );
  }
  sendJson(response, 201, { plan_template: planTemplateToJson(result.planTemplate) });
}

async function updatePlanTemplate(
  request: IncomingMessage,
  response: ServerResponse,
  useCases: PlanTemplateUseCases,
  id: string,
): Promise<void> {
  if (!isPlanTemplateId(id)) return invalidPlanTemplateIdentifier(response);
  const body = await readJsonBody(request);
  if (handleBodyFailure(body, response)) return;
  const contract = parseUpdatePlanTemplateRequest(body.value);
  if (contract.kind === "invalid") {
    return invalidRequest(response, "Plan Template", contract.issues);
  }
  const result = await useCases.updatePlanTemplate(
    id,
    planTemplateUpdateJsonToCandidate(contract.value),
  );
  if (result.kind === "validation") return invalidPlanTemplate(response, result.issues);
  if (result.kind === "not_found") {
    return sendError(
      response,
      404,
      "PLAN_TEMPLATE_NOT_FOUND",
      `Plan Template "${result.id}" was not found.`,
    );
  }
  if (result.kind === "recipe_not_found") {
    return sendError(
      response,
      404,
      "RECIPE_NOT_FOUND",
      `Recipe "${result.recipeId}" was not found.`,
    );
  }
  sendJson(response, 200, { plan_template: planTemplateToJson(result.planTemplate) });
}

async function listSubscriptions(
  response: ServerResponse,
  useCases: SubscriptionUseCases,
): Promise<void> {
  const result = await useCases.listSubscriptions();
  sendJson(response, 200, { subscriptions: result.subscriptions.map(subscriptionToJson) });
}

async function createSubscription(
  request: IncomingMessage,
  response: ServerResponse,
  useCases: SubscriptionUseCases,
): Promise<void> {
  const body = await readJsonBody(request);
  if (handleBodyFailure(body, response)) return;
  const contract = parseCreateSubscriptionRequest(body.value);
  if (contract.kind === "invalid") {
    return invalidRequest(response, "Subscription", contract.issues);
  }
  const result = await useCases.createSubscription(subscriptionJsonToCandidate(contract.value));
  if (result.kind === "validation") return invalidSubscription(response, result.issues);
  if (result.kind === "id_conflict") {
    return sendError(
      response,
      409,
      "SUBSCRIPTION_ID_CONFLICT",
      `A Subscription with identifier "${result.id}" already exists.`,
    );
  }
  if (result.kind === "overlap") return subscriptionOverlap(response, result.customerId);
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
  sendJson(response, 201, { subscription: subscriptionToJson(result.subscription) });
}

async function updateSubscription(
  request: IncomingMessage,
  response: ServerResponse,
  useCases: SubscriptionUseCases,
  id: string,
): Promise<void> {
  if (!isSubscriptionId(id)) return invalidSubscriptionIdentifier(response);
  const body = await readJsonBody(request);
  if (handleBodyFailure(body, response)) return;
  const contract = parseUpdateSubscriptionRequest(body.value);
  if (contract.kind === "invalid") {
    return invalidRequest(response, "Subscription", contract.issues);
  }
  const result = await useCases.updateSubscription(
    id,
    subscriptionUpdateJsonToCandidate(contract.value),
  );
  if (result.kind === "validation") return invalidSubscription(response, result.issues);
  if (result.kind === "not_found") {
    return sendError(
      response,
      404,
      "SUBSCRIPTION_NOT_FOUND",
      `Subscription "${result.id}" was not found.`,
    );
  }
  if (result.kind === "overlap") return subscriptionOverlap(response, result.customerId);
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
  sendJson(response, 200, { subscription: subscriptionToJson(result.subscription) });
}

function invalidPlanTemplate(response: ServerResponse, issues: readonly ApiIssueJson[]): void {
  sendError(response, 422, "INVALID_PLAN_TEMPLATE", "Plan Template is invalid.", issues);
}

function invalidSubscription(response: ServerResponse, issues: readonly ApiIssueJson[]): void {
  sendError(response, 422, "INVALID_SUBSCRIPTION", "Subscription is invalid.", issues);
}

function subscriptionOverlap(response: ServerResponse, customerId: string): void {
  sendError(
    response,
    409,
    "SUBSCRIPTION_DATE_CONFLICT",
    `Subscription overlaps another Subscription for Customer "${customerId}".`,
  );
}

function invalidPlanTemplateIdentifier(response: ServerResponse): void {
  invalidRequest(response, "Plan Template", [
    {
      path: "/id",
      code: "invalid_format",
      message: "Plan Template identifiers must be canonical lowercase UUID v4 values.",
    },
  ]);
}

function invalidSubscriptionIdentifier(response: ServerResponse): void {
  invalidRequest(response, "Subscription", [
    {
      path: "/id",
      code: "invalid_format",
      message: "Subscription identifiers must be canonical lowercase UUID v4 values.",
    },
  ]);
}

function invalidRequest(
  response: ServerResponse,
  label: "Plan Template" | "Subscription",
  issues: readonly ApiIssueJson[],
): void {
  sendError(
    response,
    400,
    "INVALID_REQUEST",
    `Request body does not match the ${label} contract.`,
    issues,
  );
}

function methodNotAllowed(response: ServerResponse, label: string): void {
  sendError(response, 405, "METHOD_NOT_ALLOWED", `The ${label} route does not allow this method.`);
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
): void {
  const body: ApiErrorJson = { error: { code, message, issues } };
  sendJson(response, status, body);
}

function sendJson(response: ServerResponse, status: number, value: unknown): void {
  if (response.headersSent) return;
  response.writeHead(status, { "content-type": "application/json; charset=utf-8" });
  response.end(JSON.stringify(value));
}
