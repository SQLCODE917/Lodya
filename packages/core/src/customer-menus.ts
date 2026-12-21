import { PLANNING_DAYS, type CustomerDaysPort, type PlanningDay } from "./customer-days.js";
import type { MenuPositionPort } from "./menu-assignments.js";
import {
  contractFailure,
  parseResponseStatus,
  type ContractParseResult,
  type FirstPartyNetworkContract,
} from "./network-contract.js";

export type CustomerMenuItem = Readonly<{
  position: number;
  displayGroup: number;
  dishName: string;
  recipeSourceKey: string | null;
}>;

export type CustomerMenu = Readonly<{
  customerId: string;
  displayName: string;
  planningDay: PlanningDay;
  mealPlanDay: number | null;
  items: readonly CustomerMenuItem[];
}>;

export type CustomerMenuWarning = Readonly<{
  code: "MISSING_RECIPE";
  customerId: string;
  planningDay: PlanningDay;
  position: number;
  message: string;
}>;

export type CustomerMenusSnapshot = Readonly<{
  menus: Readonly<Record<PlanningDay, readonly CustomerMenu[]>>;
  warnings: readonly CustomerMenuWarning[];
}>;

export async function deriveCustomerMenus(
  customersPort: Pick<CustomerDaysPort, "list">,
  menuPositionsPort: MenuPositionPort,
): Promise<CustomerMenusSnapshot> {
  const customers = [...(await customersPort.list())].sort(
    (left, right) => left.firstSourceRow - right.firstSourceRow,
  );
  const positions = [...(await menuPositionsPort.list())].sort(
    (left, right) => left.sourceRow - right.sourceRow,
  );
  const warnings: CustomerMenuWarning[] = [];
  const menus = Object.fromEntries(
    PLANNING_DAYS.map((planningDay) => [
      planningDay,
      customers.map((customer) => {
        const items = positions
          .filter(({ customerId }) => customerId === customer.customerId)
          .flatMap((position) => {
            const assignment = position.assignments[planningDay];
            if (assignment === null) return [];
            if (assignment.recipeSourceKey === null) {
              warnings.push({
                code: "MISSING_RECIPE",
                customerId: customer.customerId,
                planningDay,
                position: position.position,
                message: `Position ${position.position} dish has no exact Chinese Recipe match.`,
              });
            }
            return [
              {
                position: position.position,
                displayGroup: position.displayGroup,
                dishName: assignment.dishName,
                recipeSourceKey: assignment.recipeSourceKey,
              },
            ];
          })
          .sort((left, right) => left.position - right.position);
        return {
          customerId: customer.customerId,
          displayName: customer.displayName,
          planningDay,
          mealPlanDay: customer.days[planningDay],
          items,
        };
      }),
    ]),
  ) as unknown as CustomerMenusSnapshot["menus"];
  return { menus, warnings };
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function exact(value: Record<string, unknown>, keys: readonly string[]): boolean {
  const actual = Object.keys(value).sort();
  const expected = [...keys].sort();
  return actual.length === expected.length && actual.every((key, index) => key === expected[index]);
}

function isItem(value: unknown): value is CustomerMenuItem {
  return (
    record(value) &&
    exact(value, ["position", "displayGroup", "dishName", "recipeSourceKey"]) &&
    Number.isInteger(value.position) &&
    Number(value.position) > 0 &&
    Number.isInteger(value.displayGroup) &&
    Number(value.displayGroup) > 0 &&
    typeof value.dishName === "string" &&
    value.dishName.trim().length > 0 &&
    (value.recipeSourceKey === null ||
      (typeof value.recipeSourceKey === "string" && value.recipeSourceKey.length > 0))
  );
}

function isMenu(value: unknown, planningDay: PlanningDay): value is CustomerMenu {
  return (
    record(value) &&
    exact(value, ["customerId", "displayName", "planningDay", "mealPlanDay", "items"]) &&
    typeof value.customerId === "string" &&
    value.customerId.length > 0 &&
    typeof value.displayName === "string" &&
    value.displayName.trim().length > 0 &&
    value.planningDay === planningDay &&
    (value.mealPlanDay === null ||
      (Number.isInteger(value.mealPlanDay) && Number(value.mealPlanDay) > 0)) &&
    Array.isArray(value.items) &&
    value.items.every(isItem)
  );
}

function isWarning(value: unknown): value is CustomerMenuWarning {
  return (
    record(value) &&
    exact(value, ["code", "customerId", "planningDay", "position", "message"]) &&
    value.code === "MISSING_RECIPE" &&
    typeof value.customerId === "string" &&
    PLANNING_DAYS.includes(value.planningDay as PlanningDay) &&
    Number.isInteger(value.position) &&
    Number(value.position) > 0 &&
    typeof value.message === "string"
  );
}

export function isCustomerMenusSnapshot(value: unknown): value is CustomerMenusSnapshot {
  if (!record(value) || !exact(value, ["menus", "warnings"]) || !record(value.menus)) {
    return false;
  }
  const menus = value.menus;
  return (
    exact(menus, PLANNING_DAYS) &&
    PLANNING_DAYS.every(
      (day) => Array.isArray(menus[day]) && menus[day].every((menu) => isMenu(menu, day)),
    ) &&
    Array.isArray(value.warnings) &&
    value.warnings.every(isWarning)
  );
}

function parse(body: string): ContractParseResult<unknown> {
  try {
    return { ok: true, value: JSON.parse(body) as unknown };
  } catch {
    return contractFailure("INVALID_JSON", "The Customer Menus response must be valid JSON.");
  }
}

function jsonType(headers: Readonly<Record<string, string>>): boolean {
  return Object.entries(headers).some(
    ([key, value]) =>
      key.toLowerCase() === "content-type" && value.toLowerCase().startsWith("application/json"),
  );
}

const PATH = "/api/customer-menus";

export const CUSTOMER_MENUS_CONTRACT: FirstPartyNetworkContract<void, CustomerMenusSnapshot> =
  Object.freeze({
    method: "GET",
    path: PATH,
    allowedMethods: Object.freeze(["GET", "HEAD"]),
    encodeRequest: () => ({
      method: "GET",
      path: PATH,
      headers: { accept: "application/json" },
      body: "",
    }),
    parseRequest(request) {
      if (request.path !== PATH) {
        return contractFailure("ROUTE_NOT_FOUND", "The Customer Menus path is invalid.");
      }
      if (!this.allowedMethods.includes(request.method)) {
        return contractFailure("METHOD_NOT_ALLOWED", "The Customer Menus method is invalid.");
      }
      if (request.body) {
        return contractFailure("BODY_NOT_ALLOWED", "The Customer Menus body must be empty.");
      }
      return { ok: true, value: undefined };
    },
    encodeResponse: (value) => ({
      status: 200,
      headers: { "content-type": "application/json; charset=utf-8" },
      body: `${JSON.stringify(value)}\n`,
    }),
    parseResponse(response) {
      const status = parseResponseStatus(response, [200]);
      if (!status.ok) return status;
      if (!jsonType(response.headers)) {
        return contractFailure("INVALID_RESPONSE", "The Customer Menus response is invalid.");
      }
      const parsed = parse(response.body);
      if (!parsed.ok) return parsed;
      return isCustomerMenusSnapshot(parsed.value)
        ? { ok: true, value: parsed.value }
        : contractFailure("INVALID_RESPONSE", "The Customer Menus body has an invalid shape.");
    },
  });
