import {
  planningHeaders,
  parsePlanningWeek,
  settingsForWeek,
  ConfigurationRequiredError,
  type EditableSettingsPort,
} from "./editable-settings.js";
import {
  contractFailure,
  parseResponseStatus,
  type ContractParseResult,
  type FirstPartyNetworkContract,
} from "./network-contract.js";
import type { OrderLedgerPort } from "./order-ledger.js";

export type FreeTastingRow = Readonly<{
  firstName: string;
  lastName: string;
  recurringDeliveryAddress: string | null;
  phone: string;
  orderNumber: string;
  freeTastingDeliveryDate: string;
  lineItemQuantity: number;
  lineItemProductName: string;
  freeTastingDueDate: string | null;
}>;

export async function deriveFreeTastings(
  orderLedger: OrderLedgerPort,
  editableSettings: EditableSettingsPort,
  monday?: string,
): Promise<readonly FreeTastingRow[]> {
  const orders = await orderLedger.list();
  if (orders.length === 0) return [];
  const stored = await editableSettings.load();
  if (stored === null) throw new ConfigurationRequiredError();
  const settings = settingsForWeek(stored, monday);
  const activeSku = settings.freeTastingSkus[0];
  if (activeSku === undefined) return [];
  return orders
    .flatMap((order) =>
      order.lines.flatMap((line) => {
        const deliveryDate = line.freeTastingDeliveryDate;
        if (
          line.sku !== activeSku ||
          deliveryDate === null ||
          deliveryDate < settings.planningDateFrom ||
          deliveryDate > settings.planningDateTo
        ) {
          return [];
        }
        return [
          {
            sourceRow: line.sourceRow,
            row: {
              firstName: order.firstName,
              lastName: order.lastName,
              recurringDeliveryAddress: line.recurringDeliveryAddress,
              phone: order.phone,
              orderNumber: order.orderNumber,
              freeTastingDeliveryDate: deliveryDate,
              lineItemQuantity: line.quantity,
              lineItemProductName: line.productName,
              freeTastingDueDate: line.freeTastingDueDate,
            } satisfies FreeTastingRow,
          },
        ];
      }),
    )
    .sort(
      (left, right) =>
        left.row.freeTastingDeliveryDate.localeCompare(right.row.freeTastingDeliveryDate) ||
        left.sourceRow - right.sourceRow,
    )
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

export function isFreeTastingRow(value: unknown): value is FreeTastingRow {
  return (
    record(value) &&
    exact(value, [
      "firstName",
      "lastName",
      "recurringDeliveryAddress",
      "phone",
      "orderNumber",
      "freeTastingDeliveryDate",
      "lineItemQuantity",
      "lineItemProductName",
      "freeTastingDueDate",
    ]) &&
    typeof value.firstName === "string" &&
    typeof value.lastName === "string" &&
    optionalText(value.recurringDeliveryAddress) &&
    typeof value.phone === "string" &&
    typeof value.orderNumber === "string" &&
    typeof value.freeTastingDeliveryDate === "string" &&
    Number.isInteger(value.lineItemQuantity) &&
    Number(value.lineItemQuantity) > 0 &&
    typeof value.lineItemProductName === "string" &&
    optionalText(value.freeTastingDueDate)
  );
}

function parse(body: string): ContractParseResult<unknown> {
  try {
    return { ok: true, value: JSON.parse(body) as unknown };
  } catch {
    return contractFailure("INVALID_JSON", "The Free Tastings response must be valid JSON.");
  }
}

function jsonType(headers: Readonly<Record<string, string>>): boolean {
  return Object.entries(headers).some(
    ([key, value]) =>
      key.toLowerCase() === "content-type" && value.toLowerCase().startsWith("application/json"),
  );
}

const PATH = "/api/free-tastings";

export const FREE_TASTINGS_CONTRACT: FirstPartyNetworkContract<
  string | undefined,
  readonly FreeTastingRow[]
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
      return contractFailure("ROUTE_NOT_FOUND", "The Free Tastings path is invalid.");
    if (!this.allowedMethods.includes(request.method))
      return contractFailure("METHOD_NOT_ALLOWED", "The Free Tastings method is invalid.");
    if (request.body)
      return contractFailure("BODY_NOT_ALLOWED", "The Free Tastings body must be empty.");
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
      return contractFailure("INVALID_RESPONSE", "The Free Tastings response is invalid.");
    const parsed = parse(response.body);
    if (!parsed.ok) return parsed;
    return Array.isArray(parsed.value) && parsed.value.every(isFreeTastingRow)
      ? { ok: true, value: parsed.value }
      : contractFailure("INVALID_RESPONSE", "The Free Tastings body has an invalid shape.");
  },
});
