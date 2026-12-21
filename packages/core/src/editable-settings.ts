import { serviceWeek } from "./weekly-schedule.js";
import { validServiceDate } from "./service-scheduling.js";
import { validCalendarDate } from "./calendar-date.js";
import {
  contractFailure,
  parseResponseStatus,
  type ContractParseResult,
  type FirstPartyNetworkContract,
  type WireResponse,
} from "./network-contract.js";

export type EditableSettings = Readonly<{
  freeTastingSkus: readonly string[];
  oneDayTastingSkus: readonly string[];
  healthyMealSkus: readonly string[];
  planningDateFrom: string;
  planningDateTo: string;
}>;

export type SettingsField = keyof EditableSettings;

export type SettingsDiagnostic = Readonly<{
  code: "DATE_INVALID" | "DATE_RANGE_INVALID" | "SKU_DUPLICATE" | "SKU_EMPTY";
  field: SettingsField;
  index: number | null;
  message: string;
}>;

export type ValidateSettingsResult =
  | Readonly<{ ok: true; settings: EditableSettings }>
  | Readonly<{ ok: false; diagnostics: readonly SettingsDiagnostic[] }>;

export interface PlanningFiltersPort {
  load(
    report: "healthy-meals" | "free-tastings",
  ): Promise<EditableSettings | null> | EditableSettings | null;
}

export class ConfigurationRequiredError extends Error {
  readonly code = "CONFIGURATION_REQUIRED";

  constructor() {
    super("Planning filters are required for this view.");
    this.name = "ConfigurationRequiredError";
  }
}

const SKU_FIELDS = [
  "freeTastingSkus",
  "oneDayTastingSkus",
  "healthyMealSkus",
] as const satisfies readonly SettingsField[];

export function validateEditableSettings(candidate: EditableSettings): ValidateSettingsResult {
  const normalized: Record<string, readonly string[] | string> = {
    planningDateFrom: candidate.planningDateFrom,
    planningDateTo: candidate.planningDateTo,
  };
  const diagnostics: SettingsDiagnostic[] = [];
  for (const field of SKU_FIELDS) {
    const values: string[] = [];
    const seen = new Set<string>();
    candidate[field].forEach((sourceValue, index) => {
      const value = sourceValue.trim();
      if (value.length === 0) {
        diagnostics.push({
          code: "SKU_EMPTY",
          field,
          index,
          message: `${field}[${index}] must contain a nonempty SKU.`,
        });
      } else if (seen.has(value)) {
        diagnostics.push({
          code: "SKU_DUPLICATE",
          field,
          index,
          message: `${field}[${index}] duplicates SKU "${value}".`,
        });
      } else {
        seen.add(value);
        values.push(value);
      }
    });
    normalized[field] = values;
  }

  for (const field of ["planningDateFrom", "planningDateTo"] as const) {
    if (!validCalendarDate(candidate[field])) {
      diagnostics.push({
        code: "DATE_INVALID",
        field,
        index: null,
        message: `${field} must be a valid YYYY-MM-DD calendar date.`,
      });
    }
  }
  if (
    validCalendarDate(candidate.planningDateFrom) &&
    validCalendarDate(candidate.planningDateTo) &&
    candidate.planningDateFrom > candidate.planningDateTo
  ) {
    diagnostics.push({
      code: "DATE_RANGE_INVALID",
      field: "planningDateTo",
      index: null,
      message: "planningDateTo must be on or after planningDateFrom.",
    });
  }
  return diagnostics.length === 0
    ? { ok: true, settings: normalized as EditableSettings }
    : { ok: false, diagnostics };
}

function parseJson(body: string, subject: string): ContractParseResult<unknown> {
  try {
    return { ok: true, value: JSON.parse(body) as unknown };
  } catch {
    return contractFailure("INVALID_JSON", `The ${subject} body must be valid JSON.`);
  }
}

function jsonResponse(status: number, value: unknown): WireResponse {
  return {
    status,
    headers: { "content-type": "application/json; charset=utf-8" },
    body: `${JSON.stringify(value)}\n`,
  };
}

function hasJsonContentType(headers: Readonly<Record<string, string>>): boolean {
  return Object.entries(headers).some(
    ([name, value]) =>
      name.toLowerCase() === "content-type" && value.toLowerCase().startsWith("application/json"),
  );
}

const WEEK_HEADER = "x-lodya-planning-week";

export function planningHeaders(monday: string | undefined): Record<string, string> {
  return monday === undefined
    ? { accept: "application/json" }
    : { accept: "application/json", [WEEK_HEADER]: monday };
}

export function parsePlanningWeek(
  headers: Readonly<Record<string, string>>,
): ContractParseResult<string | undefined> {
  const monday = headers[WEEK_HEADER];
  if (
    monday !== undefined &&
    (!validServiceDate(monday) ||
      serviceWeek(monday).from !== monday ||
      !validServiceDate(serviceWeek(monday).through))
  )
    return contractFailure("INVALID_REQUEST", "The planning week must begin on a valid Monday.");
  return { ok: true, value: monday };
}

export function settingsForWeek(settings: EditableSettings, monday: string | undefined) {
  if (monday === undefined) return settings;
  const week = serviceWeek(monday);
  return { ...settings, planningDateFrom: week.from, planningDateTo: week.through };
}

const WEEK_PATH = "/api/planning-week";
const WEEK_METHODS = Object.freeze(["GET", "HEAD"]);

export const PLANNING_WEEK_CONTRACT: FirstPartyNetworkContract<void, string> = Object.freeze({
  method: "GET",
  path: WEEK_PATH,
  allowedMethods: WEEK_METHODS,
  encodeRequest() {
    return {
      method: "GET",
      path: WEEK_PATH,
      headers: { accept: "application/json" },
      body: "",
    };
  },
  parseRequest(request) {
    if (request.path !== WEEK_PATH)
      return contractFailure("ROUTE_NOT_FOUND", "The planning week path is invalid.");
    if (!WEEK_METHODS.includes(request.method))
      return contractFailure("METHOD_NOT_ALLOWED", "The planning week method is invalid.");
    if (request.body.length > 0)
      return contractFailure("BODY_NOT_ALLOWED", "The planning week request body must be empty.");
    return { ok: true, value: undefined };
  },
  encodeResponse(value) {
    return jsonResponse(200, value);
  },
  parseResponse(response) {
    const status = parseResponseStatus(response, [200]);
    if (!status.ok) return status;
    if (!hasJsonContentType(response.headers))
      return contractFailure("INVALID_RESPONSE", "The planning week response is invalid.");
    const parsed = parseJson(response.body, "planning week response");
    if (!parsed.ok) return parsed;
    return typeof parsed.value === "string" &&
      validServiceDate(parsed.value) &&
      serviceWeek(parsed.value).from === parsed.value
      ? { ok: true, value: parsed.value }
      : contractFailure(
          "INVALID_RESPONSE",
          "The planning week response body has an invalid shape.",
        );
  },
});
