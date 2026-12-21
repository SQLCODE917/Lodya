import type { Customer } from "./customer-days.js";
import { PLANNING_DAYS, type PlanningDay } from "./customer-days.js";
import type { Recipe } from "./recipe-seed.js";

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

export class MenuPositionSeedValidationError extends Error {
  readonly code = "MENU_POSITION_SEED_INVALID";

  constructor(readonly diagnostics: readonly MenuPositionDiagnostic[]) {
    super("The Input sheet contains invalid Menu Positions.");
    this.name = "MenuPositionSeedValidationError";
  }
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
