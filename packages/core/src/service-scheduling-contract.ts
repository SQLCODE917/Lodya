import {
  contractFailure,
  parseResponseStatus,
  type ContractParseResult,
  type FirstPartyNetworkContract,
  type WireRequest,
  type WireResponse,
} from "./network-contract.js";
import {
  type DemandRange,
  type DemandRow,
  type SaveServiceSchedule,
  type SaveServiceScheduleResult,
  type ScheduleCustomer,
  type ScheduleLine,
  type ServicePreview,
  type ServicePreviewResult,
  type ServiceSchedule,
  validServiceDate,
} from "./service-scheduling.js";

type Validator = (value: unknown) => boolean;

function fields(value: unknown, checks: Readonly<Record<string, Validator>>): boolean {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const record = value as Record<string, unknown>;
  const entries = Object.entries(checks);
  return (
    Object.keys(record).length === entries.length &&
    entries.every(([key, check]) => Object.hasOwn(record, key) && check(record[key]))
  );
}

const text: Validator = (value) => typeof value === "string";
const positiveInteger: Validator = (value) =>
  typeof value === "number" && Number.isSafeInteger(value) && value > 0;
const calendarDate: Validator = (value) => typeof value === "string" && validServiceDate(value);
const optional =
  (check: Validator): Validator =>
  (value) =>
    value === null || check(value);
const list =
  (check: Validator): Validator =>
  (value) =>
    Array.isArray(value) && value.every(check);
const literal =
  (expected: string): Validator =>
  (value) =>
    value === expected;

const scheduleFields = {
  lineId: positiveInteger,
  customerId: text,
  firstServiceDate: text,
  deliveryAllowance: optional((value) => typeof value === "number"),
  skippedDates: list(text),
};

function isSaveCommand(value: unknown): value is SaveServiceSchedule {
  return fields(value, { ...scheduleFields, expectedRevision: optional(positiveInteger) });
}

export function isServiceSchedule(value: unknown): value is ServiceSchedule {
  return fields(value, {
    ...scheduleFields,
    firstServiceDate: calendarDate,
    deliveryAllowance: optional(positiveInteger),
    skippedDates: list(calendarDate),
    revision: positiveInteger,
  });
}

function isDemandRange(value: unknown): value is DemandRange | null {
  return value === null || fields(value, { from: text, through: text });
}

function isScheduleCustomer(value: unknown): value is ScheduleCustomer {
  return fields(value, { customerId: text, displayName: text });
}

function isScheduleLine(value: unknown): value is ScheduleLine {
  return fields(value, {
    lineId: positiveInteger,
    orderNumber: text,
    sku: text,
    productName: text,
    quantity: positiveInteger,
    schedule: optional(isServiceSchedule),
    unresolved: optional(text),
  });
}

function isDemandRow(value: unknown): value is DemandRow {
  return fields(value, {
    date: calendarDate,
    customerId: optional(text),
    lineIds: list(positiveInteger),
    mealPlanDay: optional(positiveInteger),
    status: (status) =>
      status === "delivery" ||
      status === "skipped" ||
      status === "overlap" ||
      status === "sunday" ||
      status === "empty",
  });
}

function isPreview(value: unknown): value is ServicePreview {
  return fields(value, {
    customers: list(isScheduleCustomer),
    lines: list(isScheduleLine),
    demand: list(isDemandRow),
  });
}

function isRejection(value: unknown): boolean {
  return fields(value, { outcome: literal("rejected"), reason: text });
}

function isSaveResult(value: unknown): value is SaveServiceScheduleResult {
  return (
    fields(value, { outcome: literal("saved"), schedule: isServiceSchedule }) || isRejection(value)
  );
}

function isPreviewResult(value: unknown): value is ServicePreviewResult {
  return fields(value, { outcome: literal("ready"), preview: isPreview }) || isRejection(value);
}

const jsonHeaders = { "content-type": "application/json; charset=utf-8" };

function parseJson(wire: WireRequest | WireResponse): ContractParseResult<unknown> {
  const contentType = wire.headers["content-type"]?.split(";")[0]?.trim().toLowerCase();
  if (contentType !== "application/json") {
    return contractFailure("INVALID_CONTENT_TYPE", "The Service Scheduling body must be JSON.");
  }
  try {
    return { ok: true, value: JSON.parse(wire.body) as unknown };
  } catch {
    return contractFailure("INVALID_JSON", "The Service Scheduling body must contain valid JSON.");
  }
}

function schedulingContract<Request, Result>(
  method: "POST" | "PUT",
  path: string,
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
      const parsed = parseJson(request);
      if (!parsed.ok) return parsed;
      return isRequest(parsed.value)
        ? { ok: true, value: parsed.value }
        : contractFailure(
            "INVALID_REQUEST",
            "The Service Scheduling request has an invalid shape.",
          );
    },
    encodeResponse: (value) => ({ status: 200, headers: jsonHeaders, body: JSON.stringify(value) }),
    parseResponse(response) {
      const status = parseResponseStatus(response, [200]);
      if (!status.ok) return status;
      const parsed = parseJson(response);
      if (!parsed.ok) return parsed;
      return isResult(parsed.value)
        ? { ok: true, value: parsed.value }
        : contractFailure(
            "INVALID_RESPONSE",
            "The Service Scheduling response has an invalid shape.",
          );
    },
  };
}

export const SERVICE_PREVIEW_CONTRACT = schedulingContract(
  "POST",
  "/api/dated-demand",
  isDemandRange,
  isPreviewResult,
);
export const SAVE_SERVICE_SCHEDULE_CONTRACT = schedulingContract(
  "PUT",
  "/api/service-schedules",
  isSaveCommand,
  isSaveResult,
);
