import { queuedWriteContract } from "./queued-write.js";
import type { Customer } from "./customer-days.js";
import { PLANNING_DAYS, type PlanningDay } from "./customer-days.js";
import {
  contractFailure,
  parseResponseStatus,
  type ContractParseResult,
  type FirstPartyNetworkContract,
} from "./network-contract.js";
import type { Recipe } from "./recipe-seed.js";
import type { RecipeCatalogPort } from "./recipe-catalog.js";

export type MenuAssignment = Readonly<{
  planningDay: PlanningDay;
  dishName: string;
  recipeSourceKey: string | null;
}>;

export type MenuPosition = Readonly<{
  menuPositionId: string;
  customerId: string;
  customerDisplayName: string;
  sourceRow: number;
  position: number;
  displayGroup: number;
  assignments: Readonly<Record<PlanningDay, MenuAssignment | null>>;
}>;

export type MenuPositionSourceRow = Readonly<{
  sourceRow: number;
  customerDisplayName: string;
  displayGroup: number;
  dishes: Readonly<Record<PlanningDay, string | null>>;
}>;

export type MenuPositionDiagnostic = Readonly<{
  severity: "error" | "warning";
  code:
    | "AMBIGUOUS_CUSTOMER"
    | "DISPLAY_GROUP_INVALID"
    | "DISH_NAME_INVALID"
    | "DUPLICATE_SOURCE_ROW"
    | "MISSING_CUSTOMER"
    | "MISSING_RECIPE"
    | "SOURCE_ROW_INVALID";
  sheet: "Input";
  cell: string;
  message: string;
}>;

export type MenuPositionSeed = Readonly<{
  menuPositions: readonly MenuPosition[];
  diagnostics: readonly MenuPositionDiagnostic[];
}>;

export type MenuPositionSnapshot = Readonly<{
  menuPositions: readonly MenuPosition[];
  warnings: readonly MenuPositionDiagnostic[];
}>;

export type UpdateMenuPositionResult =
  | Readonly<{
      outcome: "updated";
      menuPosition: MenuPosition;
      warnings: readonly MenuPositionDiagnostic[];
    }>
  | Readonly<{ outcome: "invalid"; diagnostics: readonly MenuPositionDiagnostic[] }>
  | Readonly<{ outcome: "not_found"; menuPositionId: string }>;

export class MenuPositionSeedValidationError extends Error {
  readonly code = "MENU_POSITION_SEED_INVALID";

  constructor(readonly diagnostics: readonly MenuPositionDiagnostic[]) {
    super("The Input sheet contains invalid Menu Positions.");
    this.name = "MenuPositionSeedValidationError";
  }
}

export interface MenuPositionPort {
  list(): Promise<readonly MenuPosition[]> | readonly MenuPosition[];
  find(menuPositionId: string): Promise<MenuPosition | null> | MenuPosition | null;
  replace(menuPosition: MenuPosition): Promise<void> | void;
}

function inputCell(day: PlanningDay, sourceRow: number): string {
  const index = PLANNING_DAYS.indexOf(day);
  return `${String.fromCharCode(66 + index)}${sourceRow}`;
}

function error(
  code: MenuPositionDiagnostic["code"],
  cell: string,
  message: string,
): MenuPositionDiagnostic {
  return { severity: "error", code, sheet: "Input", cell, message };
}

function warning(cell: string, dishName: string): MenuPositionDiagnostic {
  return {
    severity: "warning",
    code: "MISSING_RECIPE",
    sheet: "Input",
    cell,
    message: `Dish "${dishName}" has no exact Chinese Recipe match.`,
  };
}

function recipeMatches(dishName: string, recipes: readonly Recipe[]): readonly Recipe[] {
  return recipes.filter(({ chineseName }) => chineseName === dishName);
}

function resolveAssignment(
  planningDay: PlanningDay,
  dishName: string | null,
  sourceRow: number,
  recipes: readonly Recipe[],
): Readonly<{
  assignment: MenuAssignment | null;
  diagnostics: readonly MenuPositionDiagnostic[];
}> {
  if (dishName === null) return { assignment: null, diagnostics: [] };
  if (dishName.trim().length === 0) {
    return {
      assignment: null,
      diagnostics: [
        error(
          "DISH_NAME_INVALID",
          inputCell(planningDay, sourceRow),
          "A nonempty Input dish cell must contain a visible dish name.",
        ),
      ],
    };
  }
  const matches = recipeMatches(dishName, recipes);
  return {
    assignment: {
      planningDay,
      dishName,
      recipeSourceKey: matches.length === 1 ? (matches[0]?.sourceKey ?? null) : null,
    },
    diagnostics: matches.length === 1 ? [] : [warning(inputCell(planningDay, sourceRow), dishName)],
  };
}

export function buildMenuPositionSeed(
  rows: readonly MenuPositionSourceRow[],
  customers: readonly Customer[],
  recipes: readonly Recipe[],
): MenuPositionSeed {
  const diagnostics: MenuPositionDiagnostic[] = [];
  const sourceRows = new Set<number>();
  const customerPositions = new Map<string, number>();
  const menuPositions: MenuPosition[] = [];

  for (const row of [...rows].sort((left, right) => left.sourceRow - right.sourceRow)) {
    if (!Number.isInteger(row.sourceRow) || row.sourceRow < 2) {
      diagnostics.push(
        error(
          "SOURCE_ROW_INVALID",
          `A${row.sourceRow}`,
          `Input source row ${row.sourceRow} must be an integer greater than one.`,
        ),
      );
      continue;
    }
    if (sourceRows.has(row.sourceRow)) {
      diagnostics.push(
        error(
          "DUPLICATE_SOURCE_ROW",
          `A${row.sourceRow}`,
          `Input source row ${row.sourceRow} occurs more than once.`,
        ),
      );
      continue;
    }
    sourceRows.add(row.sourceRow);
    if (!Number.isInteger(row.displayGroup) || row.displayGroup <= 0) {
      diagnostics.push(
        error(
          "DISPLAY_GROUP_INVALID",
          `J${row.sourceRow}`,
          "An Input Display Group must be a positive integer.",
        ),
      );
    }
    const matchingCustomers = customers.filter(
      ({ displayName }) => displayName === row.customerDisplayName,
    );
    if (matchingCustomers.length !== 1) {
      diagnostics.push(
        error(
          matchingCustomers.length === 0 ? "MISSING_CUSTOMER" : "AMBIGUOUS_CUSTOMER",
          `A${row.sourceRow}`,
          matchingCustomers.length === 0
            ? "The Input Customer has no exact Customer match."
            : "The Input Customer matches more than one Customer.",
        ),
      );
      continue;
    }
    const customer = matchingCustomers[0];
    if (customer === undefined) continue;
    const assignments = {} as Record<PlanningDay, MenuAssignment | null>;
    for (const day of PLANNING_DAYS) {
      const resolved = resolveAssignment(day, row.dishes[day], row.sourceRow, recipes);
      assignments[day] = resolved.assignment;
      diagnostics.push(...resolved.diagnostics);
    }
    const position = (customerPositions.get(customer.customerId) ?? 0) + 1;
    customerPositions.set(customer.customerId, position);
    menuPositions.push({
      menuPositionId: `menu-position:${row.sourceRow}`,
      customerId: customer.customerId,
      customerDisplayName: customer.displayName,
      sourceRow: row.sourceRow,
      position,
      displayGroup: row.displayGroup,
      assignments,
    });
  }

  if (diagnostics.some(({ severity }) => severity === "error")) {
    throw new MenuPositionSeedValidationError(diagnostics);
  }
  return { menuPositions, diagnostics };
}

export async function listMenuPositions(port: MenuPositionPort): Promise<MenuPositionSnapshot> {
  const menuPositions = [...(await port.list())].sort((a, b) => a.sourceRow - b.sourceRow);
  const warnings = menuPositions.flatMap((menuPosition) =>
    PLANNING_DAYS.flatMap((day) => {
      const assignment = menuPosition.assignments[day];
      return assignment !== null && assignment.recipeSourceKey === null
        ? [warning(inputCell(day, menuPosition.sourceRow), assignment.dishName)]
        : [];
    }),
  );
  return { menuPositions, warnings };
}

export async function updateMenuPosition(
  candidate: MenuPosition,
  port: MenuPositionPort,
  recipes: RecipeCatalogPort,
): Promise<UpdateMenuPositionResult> {
  const existing = await port.find(candidate.menuPositionId);
  if (existing === null) return { outcome: "not_found", menuPositionId: candidate.menuPositionId };
  const diagnostics: MenuPositionDiagnostic[] = [];
  if (!Number.isInteger(candidate.displayGroup) || candidate.displayGroup <= 0) {
    diagnostics.push(
      error(
        "DISPLAY_GROUP_INVALID",
        `J${existing.sourceRow}`,
        "An Input Display Group must be a positive integer.",
      ),
    );
  }
  const catalog = await recipes.list();
  const assignments = {} as Record<PlanningDay, MenuAssignment | null>;
  for (const day of PLANNING_DAYS) {
    const resolved = resolveAssignment(
      day,
      candidate.assignments[day]?.dishName ?? null,
      existing.sourceRow,
      catalog,
    );
    assignments[day] = resolved.assignment;
    diagnostics.push(...resolved.diagnostics);
  }
  if (diagnostics.some(({ severity }) => severity === "error")) {
    return { outcome: "invalid", diagnostics };
  }
  const menuPosition: MenuPosition = {
    ...existing,
    displayGroup: candidate.displayGroup,
    assignments,
  };
  await port.replace(menuPosition);
  return {
    outcome: "updated",
    menuPosition,
    warnings: diagnostics.filter(({ severity }) => severity === "warning"),
  };
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function exact(value: Record<string, unknown>, keys: readonly string[]): boolean {
  const actual = Object.keys(value).sort();
  const expected = [...keys].sort();
  return actual.length === expected.length && actual.every((key, index) => key === expected[index]);
}

function isAssignment(value: unknown, day: PlanningDay): value is MenuAssignment {
  return (
    record(value) &&
    exact(value, ["planningDay", "dishName", "recipeSourceKey"]) &&
    value.planningDay === day &&
    typeof value.dishName === "string" &&
    value.dishName.trim().length > 0 &&
    (value.recipeSourceKey === null ||
      (typeof value.recipeSourceKey === "string" && value.recipeSourceKey.length > 0))
  );
}

function isMenuPositionCandidate(value: unknown): value is MenuPosition {
  if (!record(value)) return false;
  const assignments = value.assignments;
  return (
    exact(value, [
      "menuPositionId",
      "customerId",
      "customerDisplayName",
      "sourceRow",
      "position",
      "displayGroup",
      "assignments",
    ]) &&
    typeof value.menuPositionId === "string" &&
    typeof value.customerId === "string" &&
    typeof value.customerDisplayName === "string" &&
    typeof value.sourceRow === "number" &&
    Number.isFinite(value.sourceRow) &&
    typeof value.position === "number" &&
    Number.isFinite(value.position) &&
    typeof value.displayGroup === "number" &&
    Number.isFinite(value.displayGroup) &&
    record(assignments) &&
    exact(assignments, PLANNING_DAYS) &&
    PLANNING_DAYS.every((day) => {
      const assignment = assignments[day];
      return (
        assignment === null ||
        (record(assignment) &&
          exact(assignment, ["planningDay", "dishName", "recipeSourceKey"]) &&
          assignment.planningDay === day &&
          typeof assignment.dishName === "string" &&
          (assignment.recipeSourceKey === null || typeof assignment.recipeSourceKey === "string"))
      );
    })
  );
}

export function isMenuPosition(value: unknown): value is MenuPosition {
  if (!record(value)) return false;
  const assignments = value.assignments;
  return (
    exact(value, [
      "menuPositionId",
      "customerId",
      "customerDisplayName",
      "sourceRow",
      "position",
      "displayGroup",
      "assignments",
    ]) &&
    typeof value.menuPositionId === "string" &&
    value.menuPositionId.length > 0 &&
    typeof value.customerId === "string" &&
    value.customerId.length > 0 &&
    typeof value.customerDisplayName === "string" &&
    value.customerDisplayName.trim().length > 0 &&
    Number.isInteger(value.sourceRow) &&
    Number(value.sourceRow) >= 2 &&
    Number.isInteger(value.position) &&
    Number(value.position) > 0 &&
    Number.isInteger(value.displayGroup) &&
    Number(value.displayGroup) > 0 &&
    record(assignments) &&
    exact(assignments, PLANNING_DAYS) &&
    PLANNING_DAYS.every((day) => assignments[day] === null || isAssignment(assignments[day], day))
  );
}

function isDiagnostic(value: unknown): value is MenuPositionDiagnostic {
  const codes = [
    "AMBIGUOUS_CUSTOMER",
    "DISPLAY_GROUP_INVALID",
    "DISH_NAME_INVALID",
    "DUPLICATE_SOURCE_ROW",
    "MISSING_CUSTOMER",
    "MISSING_RECIPE",
    "SOURCE_ROW_INVALID",
  ];
  return (
    record(value) &&
    exact(value, ["severity", "code", "sheet", "cell", "message"]) &&
    (value.severity === "error" || value.severity === "warning") &&
    typeof value.code === "string" &&
    codes.includes(value.code) &&
    (value.code === "MISSING_RECIPE" ? value.severity === "warning" : value.severity === "error") &&
    value.sheet === "Input" &&
    typeof value.cell === "string" &&
    typeof value.message === "string"
  );
}

function isSnapshot(value: unknown): value is MenuPositionSnapshot {
  return (
    record(value) &&
    exact(value, ["menuPositions", "warnings"]) &&
    Array.isArray(value.menuPositions) &&
    value.menuPositions.every(isMenuPosition) &&
    Array.isArray(value.warnings) &&
    value.warnings.every(isDiagnostic)
  );
}

function isUpdateResult(value: unknown): value is UpdateMenuPositionResult {
  if (!record(value)) return false;
  if (value.outcome === "updated") {
    return (
      exact(value, ["outcome", "menuPosition", "warnings"]) &&
      isMenuPosition(value.menuPosition) &&
      Array.isArray(value.warnings) &&
      value.warnings.every(isDiagnostic)
    );
  }
  if (value.outcome === "invalid") {
    return (
      exact(value, ["outcome", "diagnostics"]) &&
      Array.isArray(value.diagnostics) &&
      value.diagnostics.every(isDiagnostic)
    );
  }
  return (
    value.outcome === "not_found" &&
    exact(value, ["outcome", "menuPositionId"]) &&
    typeof value.menuPositionId === "string"
  );
}

function parse(body: string): ContractParseResult<unknown> {
  try {
    return { ok: true, value: JSON.parse(body) as unknown };
  } catch {
    return contractFailure("INVALID_JSON", "The Menu Position body must be valid JSON.");
  }
}

function json(status: number, value: unknown) {
  return {
    status,
    headers: { "content-type": "application/json; charset=utf-8" },
    body: `${JSON.stringify(value)}\n`,
  };
}

function jsonType(headers: Readonly<Record<string, string>>): boolean {
  return Object.entries(headers).some(
    ([key, value]) =>
      key.toLowerCase() === "content-type" && value.toLowerCase().startsWith("application/json"),
  );
}

const LIST_PATH = "/api/menu-positions";
const UPDATE_PATH = "/api/menu-positions/update";

export const LIST_MENU_POSITIONS_CONTRACT: FirstPartyNetworkContract<void, MenuPositionSnapshot> =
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
        return contractFailure("ROUTE_NOT_FOUND", "The Menu Position list path is invalid.");
      if (!this.allowedMethods.includes(request.method))
        return contractFailure("METHOD_NOT_ALLOWED", "The Menu Position list method is invalid.");
      if (request.body)
        return contractFailure("BODY_NOT_ALLOWED", "The Menu Position list body must be empty.");
      return { ok: true, value: undefined };
    },
    encodeResponse: (value) => json(200, value),
    parseResponse(response) {
      const status = parseResponseStatus(response, [200]);
      if (!status.ok) return status;
      if (!jsonType(response.headers))
        return contractFailure("INVALID_RESPONSE", "The Menu Position list response is invalid.");
      const parsed = parse(response.body);
      if (!parsed.ok) return parsed;
      return isSnapshot(parsed.value)
        ? { ok: true, value: parsed.value }
        : contractFailure("INVALID_RESPONSE", "The Menu Position list body has an invalid shape.");
    },
  });

const RECORD_UPDATE_CONTRACT: FirstPartyNetworkContract<MenuPosition, UpdateMenuPositionResult> =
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
        return contractFailure("ROUTE_NOT_FOUND", "The Menu Position update path is invalid.");
      if (request.method !== "PUT")
        return contractFailure("METHOD_NOT_ALLOWED", "The Menu Position update method is invalid.");
      if (!jsonType(request.headers))
        return contractFailure(
          "INVALID_CONTENT_TYPE",
          "The Menu Position update content type must be JSON.",
        );
      const parsed = parse(request.body);
      if (!parsed.ok) return parsed;
      return isMenuPositionCandidate(parsed.value)
        ? { ok: true, value: parsed.value }
        : contractFailure("INVALID_REQUEST", "The Menu Position update body has an invalid shape.");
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
        return contractFailure("INVALID_RESPONSE", "The Menu Position update response is invalid.");
      const parsed = parse(response.body);
      if (!parsed.ok) return parsed;
      if (!isUpdateResult(parsed.value))
        return contractFailure(
          "INVALID_RESPONSE",
          "The Menu Position update body has an invalid shape.",
        );
      const status =
        parsed.value.outcome === "updated" ? 200 : parsed.value.outcome === "invalid" ? 422 : 404;
      return status === response.status
        ? { ok: true, value: parsed.value }
        : contractFailure(
            "INVALID_RESPONSE",
            "The Menu Position update status does not match its result.",
          );
    },
  });

export const UPDATE_MENU_POSITION_CONTRACT = queuedWriteContract(RECORD_UPDATE_CONTRACT);
