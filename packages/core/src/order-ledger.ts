import {
  type LedgerOrder,
  type LedgerLine,
  workbookOrder,
  validLineFacts,
  validOrderFacts,
  exact,
  optionalText,
  record as isRecord,
} from "./order-review.js";
export type Order = LedgerOrder;
import {
  contractFailure,
  parseResponseStatus,
  type ContractParseResult,
  type FirstPartyNetworkContract,
} from "./network-contract.js";

export type OrderSourceRow = Readonly<{
  sourceRow: number;
  orderNumber: string;
  customerEmail: string;
  firstName: string;
  lastName: string;
  billingAddress: string;
  shippingAddress: string | null;
  phone: string;
  lineItemQuantity: number;
  lineItemProductName: string;
  lineItemSku: string;
  freeTastingDeliveryDate: string | null;
  deliveryDayNextWeek: string | null;
  healthyMealsDeliveryDate: string | null;
  createdOn: string;
  recurringDeliveryAddress: string | null;
  recurringCustomerName: string | null;
  healthyMealsNote: string | null;
  freeTastingDueDate: string | null;
}>;

export type OrderLine = Readonly<{
  sourceRow: number;
  quantity: number;
  productName: string;
  sku: string;
  freeTastingDeliveryDate: string | null;
  deliveryDayNextWeek: string | null;
  healthyMealsDeliveryDate: string | null;
  recurringDeliveryAddress: string | null;
  recurringCustomerName: string | null;
  healthyMealsNote: string | null;
  freeTastingDueDate: string | null;
}>;

export type OrderSnapshot = Readonly<{
  orderNumber: string;
  firstSourceRow: number;
  customerEmail: string;
  firstName: string;
  lastName: string;
  billingAddress: string;
  shippingAddress: string | null;
  phone: string;
  createdOn: string;
  lines: readonly OrderLine[];
}>;

export type OrderSeedDiagnostic = Readonly<{
  severity: "error";
  code:
    | "DUPLICATE_SOURCE_ROW"
    | "ORDER_LINE_INVALID"
    | "ORDER_NUMBER_REQUIRED"
    | "ORDER_SNAPSHOT_CONFLICT"
    | "SOURCE_ROW_INVALID";
  sheet: "Orders";
  cell: string;
  message: string;
}>;

export class OrderSeedValidationError extends Error {
  readonly code = "ORDER_SEED_INVALID";
  constructor(readonly diagnostics: readonly OrderSeedDiagnostic[]) {
    super("The Orders sheet contains invalid source rows.");
    this.name = "OrderSeedValidationError";
  }
}

export interface OrderLedgerPort {
  list(): Promise<readonly Order[]> | readonly Order[];
}

const SNAPSHOT_FIELDS = [
  "customerEmail",
  "firstName",
  "lastName",
  "billingAddress",
  "shippingAddress",
  "phone",
  "createdOn",
] as const;

function diagnostic(
  code: OrderSeedDiagnostic["code"],
  cell: string,
  message: string,
): OrderSeedDiagnostic {
  return { severity: "error", code, sheet: "Orders", cell, message };
}

function lineFromSource(row: OrderSourceRow): OrderLine {
  return {
    sourceRow: row.sourceRow,
    quantity: row.lineItemQuantity,
    productName: row.lineItemProductName,
    sku: row.lineItemSku,
    freeTastingDeliveryDate: row.freeTastingDeliveryDate,
    deliveryDayNextWeek: row.deliveryDayNextWeek,
    healthyMealsDeliveryDate: row.healthyMealsDeliveryDate,
    recurringDeliveryAddress: row.recurringDeliveryAddress,
    recurringCustomerName: row.recurringCustomerName,
    healthyMealsNote: row.healthyMealsNote,
    freeTastingDueDate: row.freeTastingDueDate,
  };
}

export function invalidOrderLineField(line: Pick<OrderLine, "quantity" | "productName" | "sku">) {
  if (!Number.isSafeInteger(line.quantity) || line.quantity <= 0) return "quantity";
  if (!line.productName.trim()) return "productName";
  if (!line.sku.trim()) return "sku";
  return null;
}

export function buildOrderSeed(sourceRows: readonly OrderSourceRow[]): readonly Order[] {
  const orders = new Map<string, { order: OrderSnapshot; firstSource: OrderSourceRow }>();
  const sourceRowsSeen = new Set<number>();
  const diagnostics: OrderSeedDiagnostic[] = [];
  for (const row of sourceRows) {
    if (!Number.isInteger(row.sourceRow) || row.sourceRow < 2) {
      diagnostics.push(
        diagnostic(
          "SOURCE_ROW_INVALID",
          `A${row.sourceRow}`,
          "Order Source Row must be an integer greater than one.",
        ),
      );
      continue;
    }
    if (sourceRowsSeen.has(row.sourceRow)) {
      diagnostics.push(
        diagnostic(
          "DUPLICATE_SOURCE_ROW",
          `A${row.sourceRow}`,
          `Orders source row ${row.sourceRow} occurs more than once.`,
        ),
      );
      continue;
    }
    sourceRowsSeen.add(row.sourceRow);
    if (row.orderNumber.trim().length === 0) {
      diagnostics.push(
        diagnostic(
          "ORDER_NUMBER_REQUIRED",
          `A${row.sourceRow}`,
          "An Order row must contain an order number.",
        ),
      );
      continue;
    }
    const line = lineFromSource(row);
    if (invalidOrderLineField(line) !== null) {
      diagnostics.push(
        diagnostic(
          "ORDER_LINE_INVALID",
          `H${row.sourceRow}`,
          "An Order Line requires a positive integer quantity, product name, and SKU.",
        ),
      );
      continue;
    }
    const existing = orders.get(row.orderNumber);
    if (existing === undefined) {
      orders.set(row.orderNumber, {
        firstSource: row,
        order: {
          orderNumber: row.orderNumber,
          firstSourceRow: row.sourceRow,
          customerEmail: row.customerEmail,
          firstName: row.firstName,
          lastName: row.lastName,
          billingAddress: row.billingAddress,
          shippingAddress: row.shippingAddress,
          phone: row.phone,
          createdOn: row.createdOn,
          lines: [line],
        },
      });
      continue;
    }
    if (SNAPSHOT_FIELDS.some((field) => existing.firstSource[field] !== row[field])) {
      diagnostics.push(
        diagnostic(
          "ORDER_SNAPSHOT_CONFLICT",
          `A${row.sourceRow}`,
          `Order "${row.orderNumber}" has conflicting snapshot values.`,
        ),
      );
      continue;
    }
    (existing.order.lines as OrderLine[]).push(line);
  }
  if (diagnostics.length > 0) throw new OrderSeedValidationError(diagnostics);
  return [...orders.values()]
    .map(({ order }) => ({
      ...order,
      lines: [...order.lines].sort((a, b) => a.sourceRow - b.sourceRow),
    }))
    .sort((a, b) => a.firstSourceRow - b.firstSourceRow)
    .map(workbookOrder);
}

export async function listOrderLedger(port: OrderLedgerPort): Promise<readonly Order[]> {
  return (await port.list())
    .map((order) => ({
      ...order,
      lines: [...order.lines].sort((a, b) => a.sourceRow - b.sourceRow),
    }))
    .sort((a, b) => a.firstSourceRow - b.firstSourceRow);
}

export function isOrderLine(value: unknown): value is LedgerLine {
  if (
    !isRecord(value) ||
    !exact(value, [
      "recipientPhone",
      "recipientEmail",
      "review",
      "contact",
      "destination",
      "sourceRow",
      "quantity",
      "productName",
      "sku",
      "freeTastingDeliveryDate",
      "deliveryDayNextWeek",
      "healthyMealsDeliveryDate",
      "recurringDeliveryAddress",
      "recurringCustomerName",
      "healthyMealsNote",
      "freeTastingDueDate",
    ])
  )
    return false;
  return (
    validLineFacts(value) &&
    Number.isSafeInteger(value.sourceRow) &&
    Number(value.sourceRow) > 1 &&
    Number.isSafeInteger(value.quantity) &&
    Number(value.quantity) > 0 &&
    typeof value.productName === "string" &&
    typeof value.sku === "string" &&
    [
      "freeTastingDeliveryDate",
      "deliveryDayNextWeek",
      "healthyMealsDeliveryDate",
      "recurringDeliveryAddress",
      "recurringCustomerName",
      "healthyMealsNote",
      "freeTastingDueDate",
    ].every((field) => optionalText(value[field]))
  );
}

export function isOrder(value: unknown): value is Order {
  if (
    !isRecord(value) ||
    !exact(value, [
      "orderNumber",
      "firstSourceRow",
      "customerEmail",
      "firstName",
      "lastName",
      "billingAddress",
      "shippingAddress",
      "phone",
      "createdOn",
      "lines",
      "purchaser",
      "shipping",
      "paymentState",
      "fulfillmentStatus",
      "issue",
      "names",
    ])
  )
    return false;
  return (
    [
      "orderNumber",
      "customerEmail",
      "firstName",
      "lastName",
      "billingAddress",
      "phone",
      "createdOn",
    ].every((field) => typeof value[field] === "string") &&
    optionalText(value.shippingAddress) &&
    Number.isInteger(value.firstSourceRow) &&
    Array.isArray(value.lines) &&
    value.lines.length > 0 &&
    value.lines.every(isOrderLine) &&
    validOrderFacts(value)
  );
}

function parseJson(body: string): ContractParseResult<unknown> {
  try {
    return { ok: true, value: JSON.parse(body) as unknown };
  } catch {
    return contractFailure("INVALID_JSON", "The Order Ledger response body must be valid JSON.");
  }
}

const ORDER_LEDGER_PATH = "/api/orders";
const ORDER_LEDGER_METHODS = Object.freeze(["GET", "HEAD"]);

export const ORDER_LEDGER_CONTRACT: FirstPartyNetworkContract<void, readonly Order[]> =
  Object.freeze({
    method: "GET",
    path: ORDER_LEDGER_PATH,
    allowedMethods: ORDER_LEDGER_METHODS,
    encodeRequest() {
      return {
        method: "GET",
        path: ORDER_LEDGER_PATH,
        headers: { accept: "application/json" },
        body: "",
      };
    },
    parseRequest(request) {
      if (request.path !== ORDER_LEDGER_PATH)
        return contractFailure("ROUTE_NOT_FOUND", "The Order Ledger path is invalid.");
      if (!ORDER_LEDGER_METHODS.includes(request.method))
        return contractFailure("METHOD_NOT_ALLOWED", "The Order Ledger method is invalid.");
      if (request.body.length > 0)
        return contractFailure("BODY_NOT_ALLOWED", "The Order Ledger request body must be empty.");
      return { ok: true, value: undefined };
    },
    encodeResponse(value) {
      return {
        status: 200,
        headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
        body: `${JSON.stringify(value)}\n`,
      };
    },
    parseResponse(response) {
      const status = parseResponseStatus(response, [200]);
      if (!status.ok) return status;
      if (response.headers["content-type"]?.toLowerCase().startsWith("application/json") !== true)
        return contractFailure("INVALID_RESPONSE", "The Order Ledger response is invalid.");
      const parsed = parseJson(response.body);
      if (!parsed.ok) return parsed;
      return Array.isArray(parsed.value) && parsed.value.every(isOrder)
        ? { ok: true, value: parsed.value }
        : contractFailure(
            "INVALID_RESPONSE",
            "The Order Ledger response body has an invalid shape.",
          );
    },
  });
