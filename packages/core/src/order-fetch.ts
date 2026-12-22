import {
  contractFailure,
  parseResponseStatus,
  type ContractParseResult,
  type FirstPartyNetworkContract,
  type WireRequest,
  type WireResponse,
} from "./network-contract.js";

export type OrderFetchReport = Readonly<{
  changed: boolean;
  pages: number;
  added: number;
  existing: number;
  testOrders: number;
  errors: readonly string[];
  warnings: readonly string[];
  failure?: string;
}>;

export type OrderFetchPort = () => Promise<OrderFetchReport>;

const path = "/api/orders/fetch";
const headers = { "content-type": "application/json; charset=utf-8" };

function parseBody(wire: WireRequest | WireResponse): ContractParseResult<unknown> {
  if (wire.headers["content-type"]?.split(";")[0]?.trim().toLowerCase() !== "application/json")
    return contractFailure("INVALID_CONTENT_TYPE", "Order fetch requires JSON.");
  try {
    return { ok: true, value: JSON.parse(wire.body) as unknown };
  } catch {
    return contractFailure("INVALID_JSON", "Order fetch requires valid JSON.");
  }
}

function isReport(value: unknown): value is OrderFetchReport {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const fields = value as Record<string, unknown>;
  return (
    Object.keys(fields).length === ("failure" in fields ? 8 : 7) &&
    typeof fields.changed === "boolean" &&
    (fields.added === 0 || fields.changed) &&
    (!("failure" in fields) || (typeof fields.failure === "string" && fields.failure.length > 0)) &&
    [fields.pages, fields.added, fields.existing, fields.testOrders].every(
      (n) => typeof n === "number" && Number.isSafeInteger(n) && n >= 0,
    ) &&
    [fields.errors, fields.warnings].every(
      (items) => Array.isArray(items) && items.every((item) => typeof item === "string"),
    )
  );
}

export const FETCH_ORDERS_CONTRACT: FirstPartyNetworkContract<void, OrderFetchReport> = {
  method: "POST",
  path,
  allowedMethods: ["POST"],
  encodeRequest: () => ({ method: "POST", path, headers, body: "{}" }),
  parseRequest(request) {
    if (request.path !== path)
      return contractFailure("ROUTE_NOT_FOUND", "Invalid order fetch path.");
    if (request.method !== "POST")
      return contractFailure("METHOD_NOT_ALLOWED", "Order fetch requires POST.");
    const parsed = parseBody(request);
    if (!parsed.ok) return parsed;
    const body = parsed.value;
    if (!body || typeof body !== "object" || Array.isArray(body) || Object.keys(body).length)
      return contractFailure("INVALID_REQUEST", "Order fetch requires an empty object.");
    return { ok: true, value: undefined };
  },
  encodeResponse: (value) => ({ status: 200, headers, body: JSON.stringify(value) }),
  parseResponse(response) {
    const status = parseResponseStatus(response, [200]);
    if (!status.ok) return status;
    const parsed = parseBody(response);
    if (!parsed.ok) return parsed;
    return isReport(parsed.value)
      ? { ok: true, value: parsed.value }
      : contractFailure("INVALID_RESPONSE", "Invalid order fetch report.");
  },
};
