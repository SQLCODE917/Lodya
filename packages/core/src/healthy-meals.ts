import {
  planningHeaders,
  parsePlanningWeek,
  settingsForWeek,
  type PlanningFiltersPort,
} from "./editable-settings.js";
import {
  contractFailure,
  parseResponseStatus,
  type ContractParseResult,
  type FirstPartyNetworkContract,
} from "./network-contract.js";
import type { OrderLedgerPort } from "./order-ledger.js";

export type HealthyMealRow = Readonly<{
  firstName: string;
  lastName: string;
  shippingAddress: string | null;
  phone: string;
  orderNumber: string;
  healthyMealsDeliveryDate: string | null;
  healthyMealsNote: string | null;
  lineItemProductName: string;
  lineItemQuantity: number;
}>;

type HealthyMealsResult = readonly HealthyMealRow[] | Readonly<{ state: "catalog-required" }>;
export async function deriveHealthyMeals(
  orderLedger: OrderLedgerPort,
  filters: PlanningFiltersPort,
  monday?: string,
): Promise<HealthyMealsResult> {
  const orders = await orderLedger.list();
  if (orders.length === 0) return [];
  const stored = await filters.load("healthy-meals");
  if (stored === null) return { state: "catalog-required" };
  const settings = settingsForWeek(stored, monday);
  const skus = new Set(settings.healthyMealSkus);
  return orders
    .flatMap((order) => {
      const createdDate = order.createdOn.slice(0, 10);
      if (createdDate < settings.planningDateFrom || createdDate > settings.planningDateTo) {
        return [];
      }
      return order.lines.flatMap((line) =>
        skus.has(line.sku)
          ? [
              {
                sourceRow: line.sourceRow,
                row: {
                  firstName: order.firstName,
                  lastName: order.lastName,
                  shippingAddress: order.shippingAddress,
                  phone: order.phone,
                  orderNumber: order.orderNumber,
                  healthyMealsDeliveryDate: line.healthyMealsDeliveryDate,
                  healthyMealsNote: line.healthyMealsNote,
                  lineItemProductName: line.productName,
                  lineItemQuantity: line.quantity,
                } satisfies HealthyMealRow,
              },
            ]
          : [],
      );
    })
    .sort((left, right) => {
      const leftDate = left.row.healthyMealsDeliveryDate;
      const rightDate = right.row.healthyMealsDeliveryDate;
      if (leftDate === null && rightDate !== null) return -1;
      if (leftDate !== null && rightDate === null) return 1;
      if (leftDate !== null && rightDate !== null && leftDate !== rightDate) {
        return leftDate < rightDate ? -1 : 1;
      }
      return left.sourceRow - right.sourceRow;
    })
    .map(({ row }) => row);
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function exact(value: Record<string, unknown>, keys: readonly string[]): boolean {
  const actual = Object.keys(value).sort();
  const expected = [...keys].sort();
  return actual.length === expected.length && actual.every((key, index) => key === expected[index]);
}

function optionalText(value: unknown): value is string | null {
  return value === null || typeof value === "string";
}

export function isHealthyMealRow(value: unknown): value is HealthyMealRow {
  return (
    record(value) &&
    exact(value, [
      "firstName",
      "lastName",
      "shippingAddress",
      "phone",
      "orderNumber",
      "healthyMealsDeliveryDate",
      "healthyMealsNote",
      "lineItemProductName",
      "lineItemQuantity",
    ]) &&
    typeof value.firstName === "string" &&
    typeof value.lastName === "string" &&
    optionalText(value.shippingAddress) &&
    typeof value.phone === "string" &&
    typeof value.orderNumber === "string" &&
    optionalText(value.healthyMealsDeliveryDate) &&
    optionalText(value.healthyMealsNote) &&
    typeof value.lineItemProductName === "string" &&
    Number.isInteger(value.lineItemQuantity) &&
    Number(value.lineItemQuantity) > 0
  );
}

function parse(body: string): ContractParseResult<unknown> {
  try {
    return { ok: true, value: JSON.parse(body) as unknown };
  } catch {
    return contractFailure("INVALID_JSON", "The Healthy Meals response must be valid JSON.");
  }
}

function jsonType(headers: Readonly<Record<string, string>>): boolean {
  return Object.entries(headers).some(
    ([key, value]) =>
      key.toLowerCase() === "content-type" && value.toLowerCase().startsWith("application/json"),
  );
}

const PATH = "/api/healthy-meals";

export const HEALTHY_MEALS_CONTRACT: FirstPartyNetworkContract<
  string | undefined,
  HealthyMealsResult
> = Object.freeze({
  method: "GET",
  path: PATH,
  allowedMethods: Object.freeze(["GET", "HEAD"]),
  encodeRequest: (monday: string | undefined) => ({
    method: "GET",
    path: PATH,
    headers: planningHeaders(monday),
    body: "",
  }),
  parseRequest(request) {
    if (request.path !== PATH)
      return contractFailure("ROUTE_NOT_FOUND", "The Healthy Meals path is invalid.");
    if (!this.allowedMethods.includes(request.method))
      return contractFailure("METHOD_NOT_ALLOWED", "The Healthy Meals method is invalid.");
    if (request.body)
      return contractFailure("BODY_NOT_ALLOWED", "The Healthy Meals body must be empty.");
    return parsePlanningWeek(request.headers);
  },
  encodeResponse: (value) => ({
    status: 200,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
    body: `${JSON.stringify(value)}\n`,
  }),
  parseResponse(response) {
    const status = parseResponseStatus(response, [200]);
    if (!status.ok) return status;
    if (!jsonType(response.headers))
      return contractFailure("INVALID_RESPONSE", "The Healthy Meals response is invalid.");
    const parsed = parse(response.body);
    if (!parsed.ok) return parsed;
    if (
      record(parsed.value) &&
      exact(parsed.value, ["state"]) &&
      parsed.value.state === "catalog-required"
    )
      return { ok: true, value: { state: "catalog-required" } };
    return Array.isArray(parsed.value) && parsed.value.every(isHealthyMealRow)
      ? { ok: true, value: parsed.value }
      : contractFailure("INVALID_RESPONSE", "The Healthy Meals body has an invalid shape.");
  },
});
