import type { OrderLine, OrderSnapshot } from "./order-ledger.js";
import type { MatchFailure } from "./purchase-match.js";
import { resolveDestination } from "./delivery.js";

type Person = Readonly<{ name: string | null; phone: string | null }>;
type Contact = Person & Readonly<{ role: "recipient" | "shipping" | "purchaser" | "recorded" }>;
export type OrderRoles = Readonly<{
  purchaser: Person | null;
  shipping: Person | null;
  paymentState: string | null;
  fulfillmentStatus: string | null;
  issue: MatchFailure | null;
}>;
const fields = ["name", "email", "phone", "address", "weekday", "tasting"] as const;
export type ReviewField = (typeof fields)[number];
export type Dispute = Readonly<{
  field: ReviewField;
  answers: readonly Readonly<{ source: "line" | "checkout"; label: string; text: string }>[];
}>;
export type RecipientFacts = Readonly<{
  recipientPhone: string | null;
  recipientEmail: string | null;
  review: readonly Dispute[];
}>;
type Destination = Readonly<{
  source: "line" | "shipping" | "missing" | "review";
  address: string | null;
}>;
export type LedgerLine = OrderLine &
  RecipientFacts &
  Readonly<{ contact: Contact | null; destination: Destination }>;
export type LedgerOrder = Omit<OrderSnapshot, "lines"> &
  OrderRoles &
  Readonly<{ names: readonly string[]; lines: readonly LedgerLine[] }>;

const trimmed = (text: string) => text.trim().replace(/\s+/g, " ");
export const searchText = (text: string) => trimmed(text).toLowerCase();
export function purchaseNames(values: readonly (string | null)[]) {
  const names = new Map<string, string>();
  for (const value of values) {
    const name = trimmed(value ?? "");
    if (name && !names.has(name.toLowerCase())) names.set(name.toLowerCase(), name);
  }
  return [...names.values()];
}

export function namesForPurchase(
  summary: string,
  recipients: readonly (string | null)[],
  purchaser: string | null,
  shipping: string | null,
  aliases: readonly string[],
) {
  return purchaseNames([summary, ...recipients, purchaser, shipping, ...aliases]);
}

function chooseContact(
  order: OrderSnapshot & OrderRoles,
  line: OrderLine & RecipientFacts,
): Contact | null {
  if (order.issue) {
    const name = trimmed(`${order.firstName} ${order.lastName}`);
    return name ? { role: "recorded", name, phone: order.phone || null } : null;
  }
  if (line.review.some((d) => d.field === "name")) return null;
  if (line.recurringCustomerName?.trim())
    return { role: "recipient", name: line.recurringCustomerName, phone: line.recipientPhone };
  if (order.shipping?.name) return { role: "shipping", ...order.shipping };
  if (order.purchaser?.name) return { role: "purchaser", ...order.purchaser };
  return null;
}
function destination(line: OrderLine & RecipientFacts, shipping: string | null): Destination {
  if (line.review.some((d) => d.field === "address")) return { source: "review", address: null };
  const { source, address } = resolveDestination(
    line.recurringDeliveryAddress ? [line.recurringDeliveryAddress] : [],
    shipping,
  );
  return { source, address };
}

export function ledgerOrder(
  snapshot: OrderSnapshot,
  roles: OrderRoles,
  recipients: readonly RecipientFacts[],
  aliases: readonly string[] = [],
): LedgerOrder {
  const order = { ...snapshot, ...roles };
  const names = namesForPurchase(
    `${order.firstName} ${order.lastName}`,
    order.lines.map((l) => l.recurringCustomerName),
    roles.purchaser?.name ?? null,
    roles.shipping?.name ?? null,
    aliases,
  );
  const lines = order.lines.map((item, i) => {
    const facts = recipients[i];
    if (!facts) throw Error("Missing Order Line facts");
    const line = { ...item, ...facts };
    return {
      ...line,
      contact: chooseContact(order, line),
      destination: destination(line, order.shippingAddress),
    };
  });
  return { ...order, names, lines };
}

export function workbookOrder(snapshot: OrderSnapshot): LedgerOrder {
  return ledgerOrder(
    snapshot,
    {
      purchaser: null,
      shipping: null,
      paymentState: null,
      fulfillmentStatus: null,
      issue: "MISSING_SOURCE",
    },
    snapshot.lines.map(() => ({ recipientPhone: null, recipientEmail: null, review: [] })),
  );
}

export function reportLine(order: LedgerOrder, line: LedgerLine) {
  const { contact, destination, sourceRow } = line;
  const [firstName = "", ...last] = (contact?.name ?? "").trim().split(/\s+/);
  return {
    orderNumber: order.orderNumber,
    lineItemProductName: line.productName,
    lineItemQuantity: line.quantity,
    sourceRow,
    contactRole: contact?.role ?? (order.issue && order.phone ? ("recorded" as const) : null),
    firstName: order.issue ? order.firstName : firstName,
    lastName: order.issue ? order.lastName : last.join(" "),
    phone: order.issue ? order.phone : (contact?.phone ?? ""),
    destination,
    reviewFields: line.review.map((d) => d.field),
  };
}
export type ReportLine = Readonly<ReturnType<typeof reportLine>>;

export function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
export function exact(value: Record<string, unknown>, keys: readonly string[]) {
  return Object.keys(value).length === keys.length && keys.every((k) => Object.hasOwn(value, k));
}
export const optionalText = (value: unknown): value is string | null =>
  value === null || typeof value === "string";
const validPerson = (p: unknown) =>
  p === null ||
  (record(p) && exact(p, ["name", "phone"]) && optionalText(p.name) && optionalText(p.phone));
const roles = ["recipient", "shipping", "purchaser", "recorded", null];
const issues: readonly (MatchFailure | null)[] = [
  null,
  "MISSING_SOURCE",
  "INVALID_SOURCE",
  "IDENTITY_MISMATCH",
  "AMBIGUOUS_VERSION",
  "LINE_MISMATCH",
  "AMBIGUOUS_LINE",
];
function validDestination(d: unknown): d is Destination {
  return (
    record(d) &&
    exact(d, ["address", "source"]) &&
    (d.source === "missing" || d.source === "review"
      ? d.address === null
      : (d.source === "shipping" || d.source === "line") &&
        typeof d.address === "string" &&
        !!d.address.trim())
  );
}
export function validDispute(d: unknown): d is Dispute {
  return (
    record(d) &&
    exact(d, ["field", "answers"]) &&
    fields.some((f) => f === d.field) &&
    Array.isArray(d.answers) &&
    d.answers.every(
      (a: unknown) =>
        record(a) &&
        exact(a, ["source", "label", "text"]) &&
        (a.source === "line" || (d.field === "weekday" && a.source === "checkout")) &&
        typeof a.label === "string" &&
        !!a.label.trim() &&
        typeof a.text === "string" &&
        !!a.text.trim(),
    ) &&
    new Set(d.answers.map((a) => a.text.trim())).size > 1
  );
}
export function validLineFacts(line: Record<string, unknown>) {
  const c = line.contact;
  if (
    !optionalText(line.recipientPhone) ||
    !optionalText(line.recipientEmail) ||
    !validDestination(line.destination) ||
    !(
      c === null ||
      (record(c) &&
        exact(c, ["role", "name", "phone"]) &&
        c.role !== null &&
        roles.some((r) => r === c.role) &&
        typeof c.name === "string" &&
        optionalText(c.phone))
    ) ||
    !Array.isArray(line.review) ||
    !line.review.every(validDispute)
  )
    return false;
  const review = line.review.map((d) => d.field);
  const values = {
    name: line.recurringCustomerName,
    email: line.recipientEmail,
    phone: line.recipientPhone,
    address: line.recurringDeliveryAddress,
    weekday: line.deliveryDayNextWeek ?? line.healthyMealsDeliveryDate,
    tasting: line.freeTastingDeliveryDate,
  };
  return (
    new Set(review).size === review.length &&
    review.every((f) => values[f] === null) &&
    review.includes("address") === (line.destination.source === "review")
  );
}
export function validOrderFacts(value: Record<string, unknown>) {
  if (
    !Array.isArray(value.names) ||
    !value.names.every((n) => typeof n === "string" && n.length > 0) ||
    !validPerson(value.purchaser) ||
    !validPerson(value.shipping) ||
    !optionalText(value.paymentState) ||
    !optionalText(value.fulfillmentStatus) ||
    !issues.some((i) => value.issue === i)
  )
    return false;
  const order = value as LedgerOrder;
  return order.lines.every((line) => {
    const c = chooseContact(order, line);
    const d = destination(line, order.shippingAddress);
    return (
      c?.role === line.contact?.role &&
      c?.name === line.contact?.name &&
      c?.phone === line.contact?.phone &&
      d.source === line.destination.source &&
      d.address === line.destination.address
    );
  });
}
export const reportFields = [
  "orderNumber",
  "lineItemProductName",
  "lineItemQuantity",
  "firstName",
  "lastName",
  "phone",
  "sourceRow",
  "contactRole",
  "destination",
  "reviewFields",
];
export function validReportLine(row: Record<string, unknown>) {
  const review = row.reviewFields;
  return (
    typeof row.firstName === "string" &&
    typeof row.lastName === "string" &&
    typeof row.phone === "string" &&
    typeof row.orderNumber === "string" &&
    typeof row.lineItemProductName === "string" &&
    Number.isSafeInteger(row.lineItemQuantity) &&
    Number(row.lineItemQuantity) > 0 &&
    (row.contactRole !== null || (!row.firstName && !row.lastName && !row.phone)) &&
    Number.isSafeInteger(row.sourceRow) &&
    Number(row.sourceRow) > 1 &&
    roles.some((r) => row.contactRole === r) &&
    validDestination(row.destination) &&
    Array.isArray(review) &&
    review.every((f) => fields.includes(f)) &&
    new Set(review).size === review.length &&
    review.includes("address") === (row.destination.source === "review") &&
    (!review.includes("name") || row.contactRole === null) &&
    (!review.includes("phone") || row.contactRole !== "recipient" || row.phone === "") &&
    (!review.includes("weekday") || row.healthyMealsDeliveryDate == null) &&
    (!review.includes("tasting") || row.freeTastingDeliveryDate == null)
  );
}
