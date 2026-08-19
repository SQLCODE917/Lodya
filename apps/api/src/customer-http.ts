import type { IncomingMessage, RequestListener, ServerResponse } from "node:http";
import {
  type ApiErrorJson,
  type ApiIssueJson,
  parseCreateCustomerRequest,
  parseUpdateCustomerRequest,
} from "@lodya/api-contracts";
import type { CustomerUseCases } from "@lodya/application";
import { isCustomerId } from "@lodya/domain";

import {
  customerJsonToCandidate,
  customerToJson,
  customerUpdateJsonToCandidate,
} from "./customer-mapping.js";

const MAX_BODY_BYTES = 1_048_576;

export function createCustomerHttpHandler(useCases: CustomerUseCases): RequestListener {
  return (request, response) => {
    routeRequest(request, response, useCases).catch(() => {
      sendError(response, 500, "INTERNAL_ERROR", "The Customer request could not be completed.");
    });
  };
}

async function routeRequest(
  request: IncomingMessage,
  response: ServerResponse,
  useCases: CustomerUseCases,
): Promise<void> {
  const url = new URL(request.url ?? "/", "http://lodya.local");
  if (url.pathname === "/api/customers") {
    if (request.method === "GET") return listCustomers(response, useCases);
    if (request.method === "POST") return createCustomer(request, response, useCases);
    return sendError(
      response,
      405,
      "METHOD_NOT_ALLOWED",
      "The Customer route does not allow this method.",
    );
  }

  const updateMatch = /^\/api\/customers\/([^/]+)$/.exec(url.pathname);
  if (updateMatch !== null) {
    if (request.method !== "PUT") {
      return sendError(
        response,
        405,
        "METHOD_NOT_ALLOWED",
        "The Customer route does not allow this method.",
      );
    }
    return updateCustomer(request, response, useCases, decodeURIComponent(updateMatch[1] ?? ""));
  }

  return sendError(response, 404, "ROUTE_NOT_FOUND", "The requested local route was not found.");
}

async function listCustomers(response: ServerResponse, useCases: CustomerUseCases): Promise<void> {
  const result = await useCases.listCustomers();
  sendJson(response, 200, { customers: result.customers.map(customerToJson) });
}

async function createCustomer(
  request: IncomingMessage,
  response: ServerResponse,
  useCases: CustomerUseCases,
): Promise<void> {
  const body = await readJsonBody(request);
  if (body.kind === "invalid_json") {
    return sendError(response, 400, "INVALID_JSON", "Request body must contain valid JSON.");
  }
  if (body.kind === "too_large") {
    return sendError(response, 400, "INVALID_REQUEST", "Request body exceeds the local limit.");
  }
  const contract = parseCreateCustomerRequest(body.value);
  if (contract.kind === "invalid") return sendInvalidRequest(response, contract.issues);

  const result = await useCases.createCustomer(customerJsonToCandidate(contract.value));
  if (result.kind === "validation") return sendInvalidCustomer(response, result.issues);
  if (result.kind === "conflict") {
    return sendError(
      response,
      409,
      "CUSTOMER_ID_CONFLICT",
      `A Customer with identifier "${result.id}" already exists.`,
    );
  }
  sendJson(response, 201, { customer: customerToJson(result.customer) });
}

async function updateCustomer(
  request: IncomingMessage,
  response: ServerResponse,
  useCases: CustomerUseCases,
  id: string,
): Promise<void> {
  if (!isCustomerId(id)) {
    return sendInvalidRequest(response, [
      {
        path: "/id",
        code: "invalid_format",
        message: "Customer identifiers must be canonical lowercase UUID v4 values.",
      },
    ]);
  }
  const body = await readJsonBody(request);
  if (body.kind === "invalid_json") {
    return sendError(response, 400, "INVALID_JSON", "Request body must contain valid JSON.");
  }
  if (body.kind === "too_large") {
    return sendError(response, 400, "INVALID_REQUEST", "Request body exceeds the local limit.");
  }
  const contract = parseUpdateCustomerRequest(body.value);
  if (contract.kind === "invalid") return sendInvalidRequest(response, contract.issues);

  const result = await useCases.updateCustomer(id, customerUpdateJsonToCandidate(contract.value));
  if (result.kind === "validation") return sendInvalidCustomer(response, result.issues);
  if (result.kind === "not_found") {
    return sendError(response, 404, "CUSTOMER_NOT_FOUND", `Customer "${result.id}" was not found.`);
  }
  sendJson(response, 200, { customer: customerToJson(result.customer) });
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

function sendInvalidRequest(response: ServerResponse, issues: readonly ApiIssueJson[]): void {
  sendError(
    response,
    400,
    "INVALID_REQUEST",
    "Request body does not match the Customer contract.",
    issues,
  );
}

function sendInvalidCustomer(response: ServerResponse, issues: readonly ApiIssueJson[]): void {
  sendError(response, 422, "INVALID_CUSTOMER", "Customer is invalid.", issues);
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
