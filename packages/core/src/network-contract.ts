export type WireRequest = Readonly<{
  method: string;
  path: string;
  headers: Readonly<Record<string, string>>;
  body: string;
}>;

export type WireResponse = Readonly<{
  status: number;
  headers: Readonly<Record<string, string>>;
  body: string;
}>;

export type ContractDiagnosticCode =
  | "BODY_NOT_ALLOWED"
  | "INVALID_CONTENT_TYPE"
  | "INVALID_JSON"
  | "INVALID_REQUEST"
  | "INVALID_RESPONSE"
  | "CONFIGURATION_REQUIRED"
  | "INTERNAL_ERROR"
  | "METHOD_NOT_ALLOWED"
  | "PAYLOAD_TOO_LARGE"
  | "ROUTE_NOT_FOUND"
  | "STORE_UNAVAILABLE";

export type ContractDiagnostic = Readonly<{
  code: ContractDiagnosticCode;
  message: string;
}>;

export type ContractParseResult<Value> =
  | Readonly<{ ok: true; value: Value }>
  | Readonly<{ ok: false; diagnostic: ContractDiagnostic }>;

export type FirstPartyNetworkContract<RequestValue, ResponseValue> = Readonly<{
  method: string;
  path: string;
  allowedMethods: readonly string[];
  encodeRequest(value: RequestValue): WireRequest;
  parseRequest(request: WireRequest): ContractParseResult<RequestValue>;
  encodeResponse(value: ResponseValue): WireResponse;
  parseResponse(response: WireResponse): ContractParseResult<ResponseValue>;
}>;

export type ApiFailureCode =
  | "CONFIGURATION_REQUIRED"
  | "INTERNAL_ERROR"
  | "INVALID_REQUEST"
  | "METHOD_NOT_ALLOWED"
  | "PAYLOAD_TOO_LARGE"
  | "ROUTE_NOT_FOUND"
  | "STORE_UNAVAILABLE";

export type ApiFailure = Readonly<{
  error: Readonly<{
    code: ApiFailureCode;
    message: string;
  }>;
}>;

export const METHOD_NOT_ALLOWED_FAILURE = Object.freeze({
  error: Object.freeze({ code: "METHOD_NOT_ALLOWED", message: "Method not allowed." }),
} as const satisfies ApiFailure);

export const INVALID_REQUEST_FAILURE = Object.freeze({
  error: Object.freeze({ code: "INVALID_REQUEST", message: "The request is invalid." }),
} as const satisfies ApiFailure);

export const PAYLOAD_TOO_LARGE_FAILURE = Object.freeze({
  error: Object.freeze({
    code: "PAYLOAD_TOO_LARGE",
    message: "The request body is too large.",
  }),
} as const satisfies ApiFailure);

export const ROUTE_NOT_FOUND_FAILURE = Object.freeze({
  error: Object.freeze({
    code: "ROUTE_NOT_FOUND",
    message: "The requested local route was not found.",
  }),
} as const satisfies ApiFailure);

export const CONFIGURATION_REQUIRED_FAILURE = Object.freeze({
  error: Object.freeze({
    code: "CONFIGURATION_REQUIRED",
    message: "Editable Settings are required for this view.",
  }),
} as const satisfies ApiFailure);

export const STORE_UNAVAILABLE_FAILURE = Object.freeze({
  error: Object.freeze({
    code: "STORE_UNAVAILABLE",
    message: "The local data store is unavailable.",
  }),
} as const satisfies ApiFailure);

export const INTERNAL_ERROR_FAILURE = Object.freeze({
  error: Object.freeze({
    code: "INTERNAL_ERROR",
    message: "The local service encountered an unexpected error.",
  }),
} as const satisfies ApiFailure);

const API_FAILURE_STATUS: Readonly<
  Record<ApiFailureCode, 400 | 404 | 405 | 409 | 413 | 500 | 503>
> = Object.freeze({
  CONFIGURATION_REQUIRED: 409,
  INTERNAL_ERROR: 500,
  INVALID_REQUEST: 400,
  METHOD_NOT_ALLOWED: 405,
  PAYLOAD_TOO_LARGE: 413,
  ROUTE_NOT_FOUND: 404,
  STORE_UNAVAILABLE: 503,
});

export function encodeApiFailure(
  failure: ApiFailure,
  headers: Readonly<Record<string, string>> = {},
): WireResponse {
  return {
    status: API_FAILURE_STATUS[failure.error.code],
    headers: { "content-type": "application/json; charset=utf-8", ...headers },
    body: `${JSON.stringify(failure)}\n`,
  };
}

export function parseApiFailure(response: WireResponse): ContractParseResult<ApiFailure> {
  const contentType = response.headers["content-type"]?.toLowerCase();
  if (contentType?.startsWith("application/json") !== true) {
    return contractFailure("INVALID_CONTENT_TYPE", "The API failure content type must be JSON.");
  }
  let value: unknown;
  try {
    value = JSON.parse(response.body) as unknown;
  } catch {
    return contractFailure("INVALID_JSON", "The API failure body must be valid JSON.");
  }
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return contractFailure("INVALID_RESPONSE", "The API failure body has an invalid shape.");
  }
  const record = value as Record<string, unknown>;
  const error = record.error;
  if (
    Object.keys(record).length !== 1 ||
    typeof error !== "object" ||
    error === null ||
    Array.isArray(error)
  ) {
    return contractFailure("INVALID_RESPONSE", "The API failure body has an invalid shape.");
  }
  const fields = error as Record<string, unknown>;
  const expected =
    fields.code === CONFIGURATION_REQUIRED_FAILURE.error.code
      ? CONFIGURATION_REQUIRED_FAILURE
      : fields.code === INTERNAL_ERROR_FAILURE.error.code
        ? INTERNAL_ERROR_FAILURE
        : fields.code === INVALID_REQUEST_FAILURE.error.code
          ? INVALID_REQUEST_FAILURE
          : fields.code === METHOD_NOT_ALLOWED_FAILURE.error.code
            ? METHOD_NOT_ALLOWED_FAILURE
            : fields.code === PAYLOAD_TOO_LARGE_FAILURE.error.code
              ? PAYLOAD_TOO_LARGE_FAILURE
              : fields.code === ROUTE_NOT_FOUND_FAILURE.error.code
                ? ROUTE_NOT_FOUND_FAILURE
                : fields.code === STORE_UNAVAILABLE_FAILURE.error.code
                  ? STORE_UNAVAILABLE_FAILURE
                  : null;
  if (
    expected === null ||
    response.status !== API_FAILURE_STATUS[expected.error.code] ||
    Object.keys(fields).length !== 2 ||
    fields.message !== expected.error.message
  ) {
    return contractFailure("INVALID_RESPONSE", "The API failure body has an invalid shape.");
  }
  return { ok: true, value: expected };
}

export function parseResponseStatus(
  response: WireResponse,
  successStatuses: readonly number[],
): ContractParseResult<void> {
  if (successStatuses.includes(response.status)) return { ok: true, value: undefined };
  const failure = parseApiFailure(response);
  if (!failure.ok) return failure;
  return contractFailure(failure.value.error.code, failure.value.error.message);
}

export function contractFailure(
  code: ContractDiagnosticCode,
  message: string,
): ContractParseResult<never> {
  return { ok: false, diagnostic: { code, message } };
}

const jsonHeaders = { "content-type": "application/json; charset=utf-8" };

function parseContractJson(
  wire: WireRequest | WireResponse,
  label: string,
): ContractParseResult<unknown> {
  const contentType = wire.headers["content-type"]?.split(";")[0]?.trim().toLowerCase();
  if (contentType !== "application/json") {
    return contractFailure("INVALID_CONTENT_TYPE", `The ${label} body must be JSON.`);
  }
  try {
    return { ok: true, value: JSON.parse(wire.body) as unknown };
  } catch {
    return contractFailure("INVALID_JSON", `The ${label} body must contain valid JSON.`);
  }
}

export function jsonExchange<Request, Result>(
  method: "POST" | "PUT",
  path: string,
  label: string,
  isRequest: (value: unknown) => value is Request,
  isResult: (value: unknown) => value is Result,
): FirstPartyNetworkContract<Request, Result> {
  return {
    method,
    path,
    allowedMethods: [method],
    encodeRequest: (request) => ({
      method,
      path,
      headers: jsonHeaders,
      body: JSON.stringify(request),
    }),
    parseRequest(request) {
      if (request.path !== path) return contractFailure("ROUTE_NOT_FOUND", "Route not found.");
      if (request.method !== method)
        return contractFailure("METHOD_NOT_ALLOWED", "Method not allowed.");
      const parsed = parseContractJson(request, label);
      if (!parsed.ok) return parsed;
      return isRequest(parsed.value)
        ? { ok: true, value: parsed.value }
        : contractFailure("INVALID_REQUEST", `The ${label} request has an invalid shape.`);
    },
    encodeResponse: (value) => ({ status: 200, headers: jsonHeaders, body: JSON.stringify(value) }),
    parseResponse(response) {
      const status = parseResponseStatus(response, [200]);
      if (!status.ok) return status;
      const parsed = parseContractJson(response, label);
      if (!parsed.ok) return parsed;
      return isResult(parsed.value)
        ? { ok: true, value: parsed.value }
        : contractFailure("INVALID_RESPONSE", `The ${label} response has an invalid shape.`);
    },
  };
}
