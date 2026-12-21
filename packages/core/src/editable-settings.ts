import { serviceWeek } from "./weekly-schedule.js";
import { validServiceDate } from "./service-scheduling.js";
import { validCalendarDate } from "./calendar-date.js";
import { queuedWriteContract } from "./queued-write.js";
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

export type SettingsUpdate = Pick<EditableSettings, "healthyMealSkus">;

export type EditableSettingsSnapshot =
  | Readonly<{ state: "empty" }>
  | Readonly<{ state: "available"; settings: EditableSettings }>;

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

export type UpdateSettingsResult =
  | Readonly<{ outcome: "updated"; settings: EditableSettings }>
  | Readonly<{ outcome: "invalid"; diagnostics: readonly SettingsDiagnostic[] }>;

export interface EditableSettingsPort {
  load(): Promise<EditableSettings | null> | EditableSettings | null;
  replace(settings: EditableSettings): Promise<void> | void;
}

export class ConfigurationRequiredError extends Error {
  readonly code = "CONFIGURATION_REQUIRED";

  constructor() {
    super("Editable Settings are required for this view.");
    this.name = "ConfigurationRequiredError";
  }
}

const SKU_FIELDS = [
  "freeTastingSkus",
  "oneDayTastingSkus",
  "healthyMealSkus",
] as const satisfies readonly SettingsField[];

const SETTINGS_FIELDS = [
  ...SKU_FIELDS,
  "planningDateFrom",
  "planningDateTo",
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

export async function loadEditableSettings(
  port: EditableSettingsPort,
): Promise<EditableSettingsSnapshot> {
  const settings = await port.load();
  return settings === null ? { state: "empty" } : { state: "available", settings };
}

export async function updateEditableSettings(
  candidate: SettingsUpdate,
  port: EditableSettingsPort,
): Promise<UpdateSettingsResult> {
  const current = await port.load();
  if (!current) throw new ConfigurationRequiredError();
  const validation = validateEditableSettings({
    ...current,
    healthyMealSkus: candidate.healthyMealSkus,
  });
  if (!validation.ok) return { outcome: "invalid", diagnostics: validation.diagnostics };
  await port.replace(validation.settings);
  return { outcome: "updated", settings: validation.settings };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function isEditableSettingsSnapshot(value: unknown): value is EditableSettingsSnapshot {
  if (!isRecord(value)) return false;
  if (value.state === "empty") return hasExactKeys(value, ["state"]);
  return (
    value.state === "available" &&
    hasExactKeys(value, ["state", "settings"]) &&
    isEditableSettings(value.settings)
  );
}

function hasExactKeys(value: Record<string, unknown>, keys: readonly string[]): boolean {
  const actual = Object.keys(value).sort();
  const expected = [...keys].sort();
  return actual.length === expected.length && actual.every((key, index) => key === expected[index]);
}

export function isEditableSettings(value: unknown): value is EditableSettings {
  if (!isRecord(value) || !hasExactKeys(value, SETTINGS_FIELDS)) return false;
  return (
    SKU_FIELDS.every(
      (field) =>
        Array.isArray(value[field]) && value[field].every((sku) => typeof sku === "string"),
    ) &&
    typeof value.planningDateFrom === "string" &&
    typeof value.planningDateTo === "string"
  );
}

function isDiagnostic(value: unknown): value is SettingsDiagnostic {
  if (!isRecord(value) || !hasExactKeys(value, ["code", "field", "index", "message"])) return false;
  return (
    ["DATE_INVALID", "DATE_RANGE_INVALID", "SKU_DUPLICATE", "SKU_EMPTY"].includes(
      value.code as string,
    ) &&
    SETTINGS_FIELDS.includes(value.field as SettingsField) &&
    (value.index === null || (Number.isInteger(value.index) && (value.index as number) >= 0)) &&
    typeof value.message === "string"
  );
}

function isUpdateResult(value: unknown): value is UpdateSettingsResult {
  if (!isRecord(value)) return false;
  if (value.outcome === "updated") {
    return hasExactKeys(value, ["outcome", "settings"]) && isEditableSettings(value.settings);
  }
  return (
    value.outcome === "invalid" &&
    hasExactKeys(value, ["outcome", "diagnostics"]) &&
    Array.isArray(value.diagnostics) &&
    value.diagnostics.every(isDiagnostic)
  );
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

const SETTINGS_PATH = "/api/settings";
const SETTINGS_METHODS = Object.freeze(["GET", "HEAD"]);

export const LOAD_SETTINGS_CONTRACT: FirstPartyNetworkContract<void, EditableSettingsSnapshot> =
  Object.freeze({
    method: "GET",
    path: SETTINGS_PATH,
    allowedMethods: SETTINGS_METHODS,
    encodeRequest() {
      return {
        method: "GET",
        path: SETTINGS_PATH,
        headers: { accept: "application/json" },
        body: "",
      };
    },
    parseRequest(request) {
      if (request.path !== SETTINGS_PATH)
        return contractFailure("ROUTE_NOT_FOUND", "The settings path is invalid.");
      if (!SETTINGS_METHODS.includes(request.method))
        return contractFailure("METHOD_NOT_ALLOWED", "The settings method is invalid.");
      if (request.body.length > 0)
        return contractFailure("BODY_NOT_ALLOWED", "The settings request body must be empty.");
      return { ok: true, value: undefined };
    },
    encodeResponse(value) {
      return jsonResponse(200, value);
    },
    parseResponse(response) {
      const status = parseResponseStatus(response, [200]);
      if (!status.ok) return status;
      if (!hasJsonContentType(response.headers))
        return contractFailure("INVALID_RESPONSE", "The settings response is invalid.");
      const parsed = parseJson(response.body, "settings response");
      if (!parsed.ok) return parsed;
      return isEditableSettingsSnapshot(parsed.value)
        ? { ok: true, value: parsed.value }
        : contractFailure("INVALID_RESPONSE", "The settings response body has an invalid shape.");
    },
  });

const UPDATE_SETTINGS_PATH = "/api/settings/update";

const RECORD_UPDATE_CONTRACT: FirstPartyNetworkContract<SettingsUpdate, UpdateSettingsResult> =
  Object.freeze({
    method: "PUT",
    path: UPDATE_SETTINGS_PATH,
    allowedMethods: Object.freeze(["PUT"]),
    encodeRequest(value) {
      return {
        method: "PUT",
        path: UPDATE_SETTINGS_PATH,
        headers: { accept: "application/json", "content-type": "application/json; charset=utf-8" },
        body: JSON.stringify(value),
      };
    },
    parseRequest(request) {
      if (request.path !== UPDATE_SETTINGS_PATH)
        return contractFailure("ROUTE_NOT_FOUND", "The settings update path is invalid.");
      if (request.method !== "PUT")
        return contractFailure("METHOD_NOT_ALLOWED", "The settings update method is invalid.");
      if (!hasJsonContentType(request.headers))
        return contractFailure(
          "INVALID_CONTENT_TYPE",
          "The settings update content type must be JSON.",
        );
      const parsed = parseJson(request.body, "settings update request");
      if (!parsed.ok) return parsed;
      const value = parsed.value;
      return isRecord(value) &&
        hasExactKeys(value, ["healthyMealSkus"]) &&
        Array.isArray(value.healthyMealSkus) &&
        value.healthyMealSkus.every((sku) => typeof sku === "string")
        ? { ok: true, value: { healthyMealSkus: value.healthyMealSkus } }
        : contractFailure(
            "INVALID_REQUEST",
            "The settings update request body has an invalid shape.",
          );
    },
    encodeResponse(value) {
      return jsonResponse(value.outcome === "updated" ? 200 : 422, value);
    },
    parseResponse(response) {
      const status = parseResponseStatus(response, [200, 422]);
      if (!status.ok) return status;
      if (!hasJsonContentType(response.headers))
        return contractFailure("INVALID_RESPONSE", "The settings update response is invalid.");
      const parsed = parseJson(response.body, "settings update response");
      if (!parsed.ok) return parsed;
      if (!isUpdateResult(parsed.value))
        return contractFailure(
          "INVALID_RESPONSE",
          "The settings update response body has an invalid shape.",
        );
      const expectedStatus = parsed.value.outcome === "updated" ? 200 : 422;
      return response.status === expectedStatus
        ? { ok: true, value: parsed.value }
        : contractFailure(
            "INVALID_RESPONSE",
            "The settings update status does not match its result.",
          );
    },
  });

export const UPDATE_SETTINGS_CONTRACT = queuedWriteContract(RECORD_UPDATE_CONTRACT);
