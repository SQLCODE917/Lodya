import { queuedWriteContract } from "./queued-write.js";
import {
  contractFailure,
  parseResponseStatus,
  type ContractParseResult,
  type FirstPartyNetworkContract,
} from "./network-contract.js";

export const PLANNING_DAYS = [
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
  "sunday",
  "nextMonday",
] as const;
export type PlanningDay = (typeof PLANNING_DAYS)[number];
export type CustomerDays = Readonly<Record<PlanningDay, number | null>>;
export type Customer = Readonly<{
  customerId: string;
  displayName: string;
  firstSourceRow: number;
  days: CustomerDays;
}>;
export type CustomerDaysSourceRow = Readonly<{
  sourceRow: number;
  displayName: string;
  days: CustomerDays;
}>;
export type CustomerDiagnostic = Readonly<{
  code: "CUSTOMER_INVALID";
  field: "displayName" | "firstSourceRow" | PlanningDay;
  message: string;
}>;
export type UpdateCustomerResult =
  | Readonly<{ outcome: "updated"; customer: Customer }>
  | Readonly<{ outcome: "invalid"; diagnostics: readonly CustomerDiagnostic[] }>
  | Readonly<{ outcome: "not_found"; customerId: string }>;

export class CustomerSeedValidationError extends Error {
  readonly code = "CUSTOMER_SEED_INVALID";
  constructor(readonly diagnostics: readonly CustomerDiagnostic[]) {
    super("The CustomerDays sheet contains invalid rows.");
    this.name = "CustomerSeedValidationError";
  }
}

export interface CustomerDaysPort {
  list(): Promise<readonly Customer[]> | readonly Customer[];
  find(customerId: string): Promise<Customer | null> | Customer | null;
  replace(customer: Customer): Promise<void> | void;
}

export function validateCustomer(customer: Customer): readonly CustomerDiagnostic[] {
  const diagnostics: CustomerDiagnostic[] = [];
  if (!Number.isInteger(customer.firstSourceRow) || customer.firstSourceRow < 2)
    diagnostics.push({
      code: "CUSTOMER_INVALID",
      field: "firstSourceRow",
      message: "A Customer Source Row must be an integer at or after row 2.",
    });
  if (customer.displayName.trim().length === 0)
    diagnostics.push({
      code: "CUSTOMER_INVALID",
      field: "displayName",
      message: "A Customer display name must be nonempty.",
    });
  for (const day of PLANNING_DAYS) {
    const value = customer.days[day];
    if (value !== null && (!Number.isInteger(value) || value <= 0))
      diagnostics.push({
        code: "CUSTOMER_INVALID",
        field: day,
        message: `${day} must be a positive integer or empty.`,
      });
  }
  return diagnostics;
}

export function buildCustomerSeed(rows: readonly CustomerDaysSourceRow[]): readonly Customer[] {
  const customers = rows.map((row) => ({
    customerId: `customer:${row.sourceRow}`,
    displayName: row.displayName,
    firstSourceRow: row.sourceRow,
    days: row.days,
  }));
  const diagnostics = customers.flatMap(validateCustomer);
  if (new Set(rows.map(({ sourceRow }) => sourceRow)).size !== rows.length)
    diagnostics.push({
      code: "CUSTOMER_INVALID",
      field: "firstSourceRow",
      message: "Customer Source Rows must be unique.",
    });
  if (diagnostics.length > 0) throw new CustomerSeedValidationError(diagnostics);
  return customers.sort((a, b) => a.firstSourceRow - b.firstSourceRow);
}

export async function listCustomerDays(port: CustomerDaysPort): Promise<readonly Customer[]> {
  return [...(await port.list())].sort((a, b) => a.firstSourceRow - b.firstSourceRow);
}

export async function updateCustomerDays(
  candidate: Customer,
  port: CustomerDaysPort,
): Promise<UpdateCustomerResult> {
  const existing = await port.find(candidate.customerId);
  if (existing === null) return { outcome: "not_found", customerId: candidate.customerId };
  const customer = {
    ...candidate,
    customerId: existing.customerId,
    firstSourceRow: existing.firstSourceRow,
    displayName: candidate.displayName.trim(),
  };
  const diagnostics = validateCustomer(customer);
  if (diagnostics.length > 0) return { outcome: "invalid", diagnostics };
  await port.replace(customer);
  return { outcome: "updated", customer };
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function exact(value: Record<string, unknown>, keys: readonly string[]) {
  const a = Object.keys(value).sort();
  const b = [...keys].sort();
  return a.length === b.length && a.every((key, index) => key === b[index]);
}
function isDays(value: unknown): value is CustomerDays {
  return (
    record(value) &&
    exact(value, PLANNING_DAYS) &&
    PLANNING_DAYS.every(
      (day) => value[day] === null || (Number.isInteger(value[day]) && Number(value[day]) > 0),
    )
  );
}
export function isCustomer(value: unknown): value is Customer {
  return (
    record(value) &&
    exact(value, ["customerId", "displayName", "firstSourceRow", "days"]) &&
    typeof value.customerId === "string" &&
    value.customerId.length > 0 &&
    typeof value.displayName === "string" &&
    value.displayName.trim().length > 0 &&
    Number.isInteger(value.firstSourceRow) &&
    Number(value.firstSourceRow) >= 2 &&
    isDays(value.days)
  );
}
function isDiagnostic(value: unknown): value is CustomerDiagnostic {
  return (
    record(value) &&
    exact(value, ["code", "field", "message"]) &&
    value.code === "CUSTOMER_INVALID" &&
    (value.field === "displayName" ||
      value.field === "firstSourceRow" ||
      PLANNING_DAYS.includes(value.field as PlanningDay)) &&
    typeof value.message === "string"
  );
}
function isResult(value: unknown): value is UpdateCustomerResult {
  if (!record(value)) return false;
  if (value.outcome === "updated")
    return exact(value, ["outcome", "customer"]) && isCustomer(value.customer);
  if (value.outcome === "invalid")
    return (
      exact(value, ["outcome", "diagnostics"]) &&
      Array.isArray(value.diagnostics) &&
      value.diagnostics.every(isDiagnostic)
    );
  return (
    value.outcome === "not_found" &&
    exact(value, ["outcome", "customerId"]) &&
    typeof value.customerId === "string"
  );
}
function parse(body: string): ContractParseResult<unknown> {
  try {
    return { ok: true, value: JSON.parse(body) as unknown };
  } catch {
    return contractFailure("INVALID_JSON", "The Customer response body must be valid JSON.");
  }
}
function json(status: number, value: unknown) {
  return {
    status,
    headers: { "content-type": "application/json; charset=utf-8" },
    body: `${JSON.stringify(value)}\n`,
  };
}
function jsonType(headers: Readonly<Record<string, string>>) {
  return Object.entries(headers).some(
    ([key, value]) =>
      key.toLowerCase() === "content-type" && value.toLowerCase().startsWith("application/json"),
  );
}

const LIST_PATH = "/api/customers";
export const LIST_CUSTOMERS_CONTRACT: FirstPartyNetworkContract<void, readonly Customer[]> =
  Object.freeze({
    method: "GET",
    path: LIST_PATH,
    allowedMethods: Object.freeze(["GET", "HEAD"]),
    encodeRequest: () => ({
      method: "GET",
      path: LIST_PATH,
      headers: { accept: "application/json" },
      body: "",
    }),
    parseRequest(request) {
      if (request.path !== LIST_PATH)
        return contractFailure("ROUTE_NOT_FOUND", "The Customer list path is invalid.");
      if (!this.allowedMethods.includes(request.method))
        return contractFailure("METHOD_NOT_ALLOWED", "The Customer list method is invalid.");
      if (request.body)
        return contractFailure("BODY_NOT_ALLOWED", "The Customer list body must be empty.");
      return { ok: true, value: undefined };
    },
    encodeResponse: (value) => json(200, value),
    parseResponse(response) {
      const status = parseResponseStatus(response, [200]);
      if (!status.ok) return status;
      if (!jsonType(response.headers))
        return contractFailure("INVALID_RESPONSE", "The Customer list response is invalid.");
      const parsed = parse(response.body);
      if (!parsed.ok) return parsed;
      return Array.isArray(parsed.value) && parsed.value.every(isCustomer)
        ? { ok: true, value: parsed.value }
        : contractFailure("INVALID_RESPONSE", "The Customer list body has an invalid shape.");
    },
  });

const UPDATE_PATH = "/api/customers/update";
const RECORD_UPDATE_CONTRACT: FirstPartyNetworkContract<Customer, UpdateCustomerResult> =
  Object.freeze({
    method: "PUT",
    path: UPDATE_PATH,
    allowedMethods: Object.freeze(["PUT"]),
    encodeRequest: (value) => ({
      method: "PUT",
      path: UPDATE_PATH,
      headers: { accept: "application/json", "content-type": "application/json; charset=utf-8" },
      body: JSON.stringify(value),
    }),
    parseRequest(request) {
      if (request.path !== UPDATE_PATH)
        return contractFailure("ROUTE_NOT_FOUND", "The Customer update path is invalid.");
      if (request.method !== "PUT")
        return contractFailure("METHOD_NOT_ALLOWED", "The Customer update method is invalid.");
      if (!jsonType(request.headers))
        return contractFailure(
          "INVALID_CONTENT_TYPE",
          "The Customer update content type must be JSON.",
        );
      const parsed = parse(request.body);
      if (!parsed.ok) return parsed;
      return isCustomer(parsed.value)
        ? { ok: true, value: parsed.value }
        : contractFailure("INVALID_REQUEST", "The Customer update body has an invalid shape.");
    },
    encodeResponse(value) {
      return json(
        value.outcome === "updated" ? 200 : value.outcome === "invalid" ? 422 : 404,
        value,
      );
    },
    parseResponse(response) {
      const parsedStatus = parseResponseStatus(response, [200, 404, 422]);
      if (!parsedStatus.ok) return parsedStatus;
      if (!jsonType(response.headers))
        return contractFailure("INVALID_RESPONSE", "The Customer update response is invalid.");
      const parsed = parse(response.body);
      if (!parsed.ok) return parsed;
      if (!isResult(parsed.value))
        return contractFailure(
          "INVALID_RESPONSE",
          "The Customer update body has an invalid shape.",
        );
      const status =
        parsed.value.outcome === "updated" ? 200 : parsed.value.outcome === "invalid" ? 422 : 404;
      return status === response.status
        ? { ok: true, value: parsed.value }
        : contractFailure(
            "INVALID_RESPONSE",
            "The Customer update status does not match its result.",
          );
    },
  });

export const UPDATE_CUSTOMER_CONTRACT = queuedWriteContract(RECORD_UPDATE_CONTRACT);
