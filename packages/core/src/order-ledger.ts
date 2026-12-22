import {
  invalidOrderLineField,
  type Order,
  type OrderLine,
  type OrderSnapshot,
  type LedgerLine,
  type OrderSourceRow,
} from "./order.js";
import {
  searchText,
  validLineFacts,
  validOrderFacts,
  exact,
  optionalText,
  record as isRecord,
} from "./order-review.js";

import {
  contractFailure,
  parseResponseStatus,
  type ContractParseResult,
  type FirstPartyNetworkContract,
} from "./network-contract.js";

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

export const ORDERS_PER_PAGE = 50;
export type OrderQuery = Readonly<{ search: string; page: number; selected: number | null }>;
export const FIRST_ORDERS: OrderQuery = Object.freeze({ search: "", page: 0, selected: null });
export type OrderPage = Readonly<{ orders: readonly Order[]; total: number; page: number }>;
export interface OrderLedgerPort {
  page(query: OrderQuery): OrderPage;
}
export type ReportWindow = Readonly<{
  date: "purchase" | "tasting";
  from: string;
  through: string;
  skus: readonly string[];
}>;
export interface OrderReportPort {
  hasOrders(): boolean;
  candidates(window: ReportWindow): readonly Order[];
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

export function buildOrderSeed(sourceRows: readonly OrderSourceRow[]): readonly OrderSnapshot[] {
  const orders = new Map<string, Omit<OrderSnapshot, "lines"> & { lines: OrderLine[] }>();
  const sourceRowsSeen = new Set<number>();
  const diagnostics: OrderSeedDiagnostic[] = [];
  // Insertion order now defines both the purchase position and the line order.
  for (const row of [...sourceRows].sort((a, b) => a.sourceRow - b.sourceRow)) {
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
      });
      continue;
    }
    if (SNAPSHOT_FIELDS.some((field) => existing[field] !== row[field])) {
      diagnostics.push(
        diagnostic(
          "ORDER_SNAPSHOT_CONFLICT",
          `A${row.sourceRow}`,
          `Order "${row.orderNumber}" has conflicting snapshot values.`,
        ),
      );
      continue;
    }
    existing.lines.push(line);
  }
  if (diagnostics.length > 0) throw new OrderSeedValidationError(diagnostics);
  return [...orders.values()];
}

export function listOrderLedger(
  port: OrderLedgerPort,
  query: OrderQuery = FIRST_ORDERS,
): OrderPage {
  return port.page({ ...query, search: searchText(query.search) });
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
    ((value.quantity === null &&
      value.productName === null &&
      value.sku === null &&
      typeof value.recurringCustomerName === "string" &&
      !!value.recurringCustomerName.trim()) ||
      (Number.isSafeInteger(value.quantity) &&
        Number(value.quantity) > 0 &&
        typeof value.productName === "string" &&
        typeof value.sku === "string")) &&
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
    ["orderNumber", "customerEmail", "firstName", "lastName", "billingAddress", "phone"].every(
      (field) => typeof value[field] === "string",
    ) &&
    optionalText(value.shippingAddress) &&
    Number.isInteger(value.firstSourceRow) &&
    Array.isArray(value.lines) &&
    value.lines.length > 0 &&
    value.lines.every(isOrderLine) &&
    (value.createdOn === null
      ? String(value.orderNumber).startsWith("manual:") &&
        value.lines.length === 1 &&
        value.lines[0]?.sku === null
      : typeof value.createdOn === "string" && value.lines.every((line) => line.sku !== null)) &&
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

const QUERY_HEADER = "x-lodya-orders";
function validQuery(value: unknown): value is OrderQuery {
  return (
    isRecord(value) &&
    exact(value, ["search", "page", "selected"]) &&
    typeof value.search === "string" &&
    value.search.length <= 256 &&
    Number.isSafeInteger(value.page) &&
    Number(value.page) >= 0 &&
    (value.selected === null ||
      (Number.isSafeInteger(value.selected) && Number(value.selected) > 1))
  );
}
function validPage(value: unknown): value is OrderPage {
  if (
    !isRecord(value) ||
    !exact(value, ["orders", "page", "total"]) ||
    !Number.isSafeInteger(value.total) ||
    !Number.isSafeInteger(value.page) ||
    !Array.isArray(value.orders)
  )
    return false;
  const { orders } = value;
  const page = Number(value.page),
    total = Number(value.total),
    start = page * ORDERS_PER_PAGE;
  return (
    page >= 0 &&
    total >= 0 &&
    start < Math.max(1, total) &&
    orders.length === Math.min(ORDERS_PER_PAGE, total - start) &&
    orders.every(isOrder) &&
    orders.every((o, i) => (orders[i - 1]?.firstSourceRow ?? 0) < o.firstSourceRow)
  );
}
export const ORDER_LEDGER_CONTRACT: FirstPartyNetworkContract<OrderQuery | undefined, OrderPage> =
  Object.freeze({
    method: "GET",
    path: ORDER_LEDGER_PATH,
    allowedMethods: ORDER_LEDGER_METHODS,
    encodeRequest(query = FIRST_ORDERS) {
      return {
        method: "GET",
        path: ORDER_LEDGER_PATH,
        headers: {
          accept: "application/json",
          [QUERY_HEADER]: encodeURIComponent(JSON.stringify(query)),
        },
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
      const encoded = request.headers[QUERY_HEADER];
      if (encoded === undefined) return { ok: true, value: FIRST_ORDERS };
      try {
        const query: unknown = JSON.parse(decodeURIComponent(encoded));
        if (validQuery(query)) return { ok: true, value: query };
      } catch {
        /* Never echo private search text in diagnostics. */
      }
      return contractFailure("INVALID_REQUEST", "Invalid Order Ledger search or page.");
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
      return validPage(parsed.value)
        ? { ok: true, value: parsed.value }
        : contractFailure(
            "INVALID_RESPONSE",
            "The Order Ledger response body has an invalid shape.",
          );
    },
  });
