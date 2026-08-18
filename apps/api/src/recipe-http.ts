import type { IncomingMessage, RequestListener, ServerResponse } from "node:http";
import {
  type ApiErrorJson,
  type ApiIssueJson,
  parseCreateRecipeRequest,
  parseUpdateRecipeRequest,
} from "@lodya/api-contracts";
import type { RecipeUseCases } from "@lodya/application";
import { isRecipeId } from "@lodya/domain";

import {
  recipeJsonToCandidate,
  recipeToJson,
  recipeUpdateJsonToCandidate,
} from "./recipe-mapping.js";

const MAX_BODY_BYTES = 1_048_576;

export function createRecipeHttpHandler(useCases: RecipeUseCases): RequestListener {
  return (request, response) => {
    routeRequest(request, response, useCases).catch(() => {
      sendError(response, 500, "INTERNAL_ERROR", "The Recipe request could not be completed.");
    });
  };
}

async function routeRequest(
  request: IncomingMessage,
  response: ServerResponse,
  useCases: RecipeUseCases,
): Promise<void> {
  const url = new URL(request.url ?? "/", "http://lodya.local");
  if (url.pathname === "/api/recipes") {
    if (request.method === "GET") return listRecipes(response, useCases);
    if (request.method === "POST") return createRecipe(request, response, useCases);
    return sendError(
      response,
      405,
      "METHOD_NOT_ALLOWED",
      "The Recipe route does not allow this method.",
    );
  }

  const updateMatch = /^\/api\/recipes\/([^/]+)$/.exec(url.pathname);
  if (updateMatch !== null) {
    if (request.method !== "PUT") {
      return sendError(
        response,
        405,
        "METHOD_NOT_ALLOWED",
        "The Recipe route does not allow this method.",
      );
    }
    return updateRecipe(request, response, useCases, decodeURIComponent(updateMatch[1] ?? ""));
  }

  return sendError(response, 404, "ROUTE_NOT_FOUND", "The requested local route was not found.");
}

async function listRecipes(response: ServerResponse, useCases: RecipeUseCases): Promise<void> {
  const result = await useCases.listRecipes();
  sendJson(response, 200, { recipes: result.recipes.map(recipeToJson) });
}

async function createRecipe(
  request: IncomingMessage,
  response: ServerResponse,
  useCases: RecipeUseCases,
): Promise<void> {
  const body = await readJsonBody(request);
  if (body.kind === "invalid_json") {
    return sendError(response, 400, "INVALID_JSON", "Request body must contain valid JSON.");
  }
  if (body.kind === "too_large") {
    return sendError(response, 400, "INVALID_REQUEST", "Request body exceeds the local limit.");
  }
  const contract = parseCreateRecipeRequest(body.value);
  if (contract.kind === "invalid") return sendInvalidRequest(response, contract.issues);

  const result = await useCases.createRecipe(recipeJsonToCandidate(contract.value));
  if (result.kind === "validation") return sendInvalidRecipe(response, result.issues);
  if (result.kind === "conflict") {
    return sendError(
      response,
      409,
      "RECIPE_ID_CONFLICT",
      `A Recipe with identifier "${result.id}" already exists.`,
    );
  }
  sendJson(response, 201, { recipe: recipeToJson(result.recipe) });
}

async function updateRecipe(
  request: IncomingMessage,
  response: ServerResponse,
  useCases: RecipeUseCases,
  id: string,
): Promise<void> {
  if (!isRecipeId(id)) {
    return sendInvalidRequest(response, [
      {
        path: "/id",
        code: "invalid_format",
        message: "Recipe identifiers must be canonical lowercase UUID v4 values.",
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
  const contract = parseUpdateRecipeRequest(body.value);
  if (contract.kind === "invalid") return sendInvalidRequest(response, contract.issues);

  const result = await useCases.updateRecipe(id, recipeUpdateJsonToCandidate(contract.value));
  if (result.kind === "validation") return sendInvalidRecipe(response, result.issues);
  if (result.kind === "not_found") {
    return sendError(response, 404, "RECIPE_NOT_FOUND", `Recipe "${result.id}" was not found.`);
  }
  sendJson(response, 200, { recipe: recipeToJson(result.recipe) });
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
    "Request body does not match the Recipe contract.",
    issues,
  );
}

function sendInvalidRecipe(response: ServerResponse, issues: readonly ApiIssueJson[]): void {
  sendError(response, 422, "INVALID_RECIPE", "Recipe is invalid.", issues);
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
