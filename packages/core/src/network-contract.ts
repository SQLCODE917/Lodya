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
  | "METHOD_NOT_ALLOWED"
  | "PAYLOAD_TOO_LARGE"
  | "ROUTE_NOT_FOUND";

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
  | "INVALID_REQUEST"
  | "METHOD_NOT_ALLOWED"
  | "PAYLOAD_TOO_LARGE"
  | "ROUTE_NOT_FOUND";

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

export function encodeApiFailure(
  status: 400 | 404 | 405 | 413,
  failure: ApiFailure,
  headers: Readonly<Record<string, string>> = {},
): WireResponse {
  return {
    status,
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
    fields.code === INVALID_REQUEST_FAILURE.error.code
      ? INVALID_REQUEST_FAILURE
      : fields.code === METHOD_NOT_ALLOWED_FAILURE.error.code
        ? METHOD_NOT_ALLOWED_FAILURE
        : fields.code === PAYLOAD_TOO_LARGE_FAILURE.error.code
          ? PAYLOAD_TOO_LARGE_FAILURE
          : fields.code === ROUTE_NOT_FOUND_FAILURE.error.code
            ? ROUTE_NOT_FOUND_FAILURE
            : null;
  if (
    expected === null ||
    Object.keys(fields).length !== 2 ||
    fields.message !== expected.error.message
  ) {
    return contractFailure("INVALID_RESPONSE", "The API failure body has an invalid shape.");
  }
  return { ok: true, value: expected };
}

export function contractFailure(
  code: ContractDiagnosticCode,
  message: string,
): ContractParseResult<never> {
  return { ok: false, diagnostic: { code, message } };
}
