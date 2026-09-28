import {
  contractFailure,
  parseApiFailure,
  type ContractParseResult,
  type FirstPartyNetworkContract,
} from "./network-contract.js";

export const RUNTIME_STATUS = Object.freeze({
  status: "ready",
  store: "sqlite",
  dataState: "present",
} as const);

export const EMPTY_RUNTIME_STATUS = Object.freeze({
  status: "ready",
  store: "sqlite",
  dataState: "empty",
} as const);

export type DataState = "empty" | "present";

export type RuntimeStatus = Readonly<{
  status: "ready";
  store: "sqlite";
  dataState: DataState;
}>;

export interface RuntimeStatePort {
  inspect(): Promise<DataState> | DataState;
}

export class StoreUnavailableError extends Error {
  readonly code = "STORE_UNAVAILABLE";

  constructor(options?: ErrorOptions) {
    super("The local data store is unavailable.", options);
    this.name = "StoreUnavailableError";
  }
}

export async function getRuntimeStatus(port: RuntimeStatePort): Promise<RuntimeStatus> {
  return { status: "ready", store: "sqlite", dataState: await port.inspect() };
}

const RUNTIME_STATUS_ALLOWED_METHODS = Object.freeze(["GET", "HEAD"]);
const RUNTIME_STATUS_PATH = "/api/status";

export function isRuntimeStatus(value: unknown): value is RuntimeStatus {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const candidate = value as Record<string, unknown>;
  return (
    Object.keys(candidate).length === 3 &&
    candidate.status === RUNTIME_STATUS.status &&
    candidate.store === RUNTIME_STATUS.store &&
    (candidate.dataState === "empty" || candidate.dataState === "present")
  );
}

function parseJson(body: string): ContractParseResult<unknown> {
  try {
    return { ok: true, value: JSON.parse(body) as unknown };
  } catch {
    return contractFailure("INVALID_JSON", "The runtime-status response body must be valid JSON.");
  }
}

export const RUNTIME_STATUS_CONTRACT: FirstPartyNetworkContract<void, RuntimeStatus> =
  Object.freeze({
    method: "GET",
    path: RUNTIME_STATUS_PATH,
    allowedMethods: RUNTIME_STATUS_ALLOWED_METHODS,
    encodeRequest(): ReturnType<FirstPartyNetworkContract<void, RuntimeStatus>["encodeRequest"]> {
      return {
        method: "GET",
        path: RUNTIME_STATUS_PATH,
        headers: { accept: "application/json" },
        body: "",
      };
    },
    parseRequest(request) {
      if (request.path !== RUNTIME_STATUS_PATH) {
        return contractFailure("ROUTE_NOT_FOUND", "The runtime-status request path is invalid.");
      }
      if (!RUNTIME_STATUS_ALLOWED_METHODS.includes(request.method)) {
        return contractFailure("METHOD_NOT_ALLOWED", "The runtime-status method is invalid.");
      }
      if (request.body.length > 0) {
        return contractFailure(
          "BODY_NOT_ALLOWED",
          "The runtime-status request body must be empty.",
        );
      }
      return { ok: true, value: undefined };
    },
    encodeResponse(value) {
      return {
        status: 200,
        headers: { "content-type": "application/json; charset=utf-8" },
        body: `${JSON.stringify(value)}\n`,
      };
    },
    parseResponse(response) {
      if (response.status !== 200) {
        const failure = parseApiFailure(response);
        if (!failure.ok) return failure;
        return contractFailure(failure.value.error.code, failure.value.error.message);
      }
      const contentType = response.headers["content-type"]?.toLowerCase();
      if (contentType?.startsWith("application/json") !== true) {
        return contractFailure(
          "INVALID_CONTENT_TYPE",
          "The runtime-status response content type must be JSON.",
        );
      }
      const parsed = parseJson(response.body);
      if (!parsed.ok) return parsed;
      if (!isRuntimeStatus(parsed.value)) {
        return contractFailure(
          "INVALID_RESPONSE",
          "The runtime-status response body has an invalid shape.",
        );
      }
      return { ok: true, value: parsed.value };
    },
  });
