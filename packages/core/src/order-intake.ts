import type { resolveDelivery, resolveDestination } from "./delivery.js";
import { validCalendarDate } from "./calendar-date.js";
import {
  invalidOrderLineField,
  type Dispute,
  type OrderSnapshot,
  type OrderLine,
} from "./order.js";

type AddressContact = Readonly<{
  firstName: string | null;
  lastName: string | null;
  phone: string | null;
  address: string | null;
}>;

type Recipient = Readonly<{
  name: string | null;
  email: string | null;
  phone: string | null;
  address: string | null;
}>;

type PurchasedLine = Omit<
  OrderLine,
  "sourceRow" | "recurringDeliveryAddress" | "recurringCustomerName"
> &
  Readonly<{
    quantity: number;
    productName: string;
    sku: string;
    recipientDisputes?: readonly Dispute[];
    recipient: Recipient | null;
    destination: ReturnType<typeof resolveDestination>;
  }>;

type StoreLine = Readonly<{ lineId: string; productId: string; variantId: string }>;
type StoreOrigin = Readonly<{
  kind: "squarespace";
  externalId: string;
  responseId: number;
  resultPosition: number;
  customerId: string | null;
  paymentState: string;
  fulfillmentStatus: string;
}>;

type Purchase<Origin, LineSource> = Readonly<{
  origin: Origin;
  orderNumber: string;
  createdOn: string;
  purchaser: AddressContact & Readonly<{ email: string | null }>;
  shipping: AddressContact | null;
  lines: readonly (PurchasedLine & Readonly<LineSource>)[];
}>;

export type StorePurchase = Purchase<
  StoreOrigin,
  { provider: StoreLine; delivery: ReturnType<typeof resolveDelivery>["delivery"] }
>;
export type IncomingOrder =
  | Purchase<Readonly<{ kind: "manual" }>, { provider: null; delivery: null }>
  | StorePurchase;
type Summary = Pick<OrderSnapshot, "firstName" | "lastName" | "phone">;
export type AcceptedOrder<T extends IncomingOrder = IncomingOrder> = T & {
  readonly summary: Summary;
};

export interface OrderAppendPort {
  append(order: AcceptedOrder): "added" | "existing" | "conflict";
}

// Choose one person before reading any summary fields.
function orderSummary(order: IncomingOrder): Summary {
  let contact: AddressContact = order.purchaser;
  if (order.origin.kind === "squarespace") {
    for (const { recipient } of order.lines) {
      if (!recipient?.name) continue;
      const [firstName = "", ...rest] = recipient.name.split(/\s+/);
      return { firstName, lastName: rest.join(" "), phone: recipient.phone ?? "" };
    }
    if (order.shipping?.firstName || order.shipping?.lastName) contact = order.shipping;
  }
  return {
    firstName: contact.firstName ?? "",
    lastName: contact.lastName ?? "",
    phone: (contact.firstName || contact.lastName) && contact.phone ? contact.phone : "",
  };
}

export type OrderIntakeResult =
  | Readonly<{ outcome: "added" | "existing" | "conflict" }>
  | Readonly<{ outcome: "invalid"; field: string }>;

export function validOrderTime(value: string): boolean {
  return (
    /^\d{4}-\d\d-\d\dT([01]\d|2[0-3]):[0-5]\d:[0-5]\d(\.\d+)?Z$/.test(value) &&
    validCalendarDate(value.slice(0, 10))
  );
}

export function prepareOrder<T extends IncomingOrder>(
  order: T,
):
  | Readonly<{ outcome: "accepted"; order: AcceptedOrder<T> }>
  | Readonly<{ outcome: "invalid"; field: string }> {
  const { origin } = order;
  const number = order.orderNumber.trim();
  if (!number || (origin.kind === "squarespace" && number.startsWith("manual:")))
    return { outcome: "invalid", field: "orderNumber" };
  if (!validOrderTime(order.createdOn)) return { outcome: "invalid", field: "createdOn" };
  if (!order.lines.length) return { outcome: "invalid", field: "lines" };
  const seen = new Set<string>();
  for (const [i, line] of order.lines.entries()) {
    if (line.provider) {
      const { lineId } = line.provider;
      if (!lineId.trim()) return { outcome: "invalid", field: `lineItems[${i}].id` };
      if (seen.has(lineId)) return { outcome: "invalid", field: `lineItems[${i}].id: duplicate` };
      seen.add(lineId);
    }
    const field = invalidOrderLineField(line);
    if (field) return { outcome: "invalid", field: `lines[${i}].${field}` };
    for (const date of ["freeTastingDeliveryDate", "healthyMealsDeliveryDate"] as const) {
      if (line[date] !== null && !validCalendarDate(line[date]))
        return { outcome: "invalid", field: `lines[${i}].${date}` };
    }
  }
  const orderNumber = origin.kind === "manual" ? `manual:${number}` : number;
  return {
    outcome: "accepted",
    order: Object.assign({}, order, { orderNumber, summary: orderSummary(order) }),
  };
}

export function appendOrder(order: IncomingOrder, port: OrderAppendPort): OrderIntakeResult {
  const result = prepareOrder(order);
  return result.outcome === "invalid" ? result : { outcome: port.append(result.order) };
}
