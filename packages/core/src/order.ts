import type { MatchFailure } from "./purchase-match.js";
export type OrderLine = Readonly<{
  sourceRow: number;
  quantity: number | null;
  productName: string | null;
  sku: string | null;
  freeTastingDeliveryDate: string | null;
  deliveryDayNextWeek: string | null;
  healthyMealsDeliveryDate: string | null;
  recurringDeliveryAddress: string | null;
  recurringCustomerName: string | null;
  healthyMealsNote: string | null;
  freeTastingDueDate: string | null;
}>;

export type OrderSnapshot<Line extends OrderLine = OrderLine> = Readonly<{
  orderNumber: string;
  firstSourceRow: number;
  customerEmail: string;
  firstName: string;
  lastName: string;
  billingAddress: string;
  shippingAddress: string | null;
  phone: string;
  createdOn: string | null;
  lines: readonly Line[];
}>;

type Person = Readonly<{ name: string | null; phone: string | null }>;
export type Contact = Person &
  Readonly<{ role: "recipient" | "shipping" | "purchaser" | "recorded" }>;
export type OrderRoles = Readonly<{
  purchaser: Person | null;
  shipping: Person | null;
  paymentState: string | null;
  fulfillmentStatus: string | null;
  issue: MatchFailure | null;
}>;
export const reviewFields = ["name", "email", "phone", "address", "weekday", "tasting"] as const;
export type ReviewField = (typeof reviewFields)[number];
export type Dispute = Readonly<{
  field: ReviewField;
  answers: readonly Readonly<{ source: "line" | "checkout"; label: string; text: string }>[];
}>;
export type RecipientFacts = Readonly<{
  recipientPhone: string | null;
  recipientEmail: string | null;
  review: readonly Dispute[];
}>;
export type Destination = Readonly<{
  source: "line" | "shipping" | "missing" | "review";
  address: string | null;
}>;
export type LedgerLine = OrderLine &
  RecipientFacts &
  Readonly<{ contact: Contact | null; destination: Destination }>;
export type Order = OrderSnapshot<LedgerLine> & OrderRoles & Readonly<{ names: readonly string[] }>;

export type OrderSourceRow = Omit<OrderSnapshot, "lines" | "firstSourceRow" | "createdOn"> &
  Omit<OrderLine, "quantity" | "productName" | "sku"> &
  Readonly<{
    createdOn: string;
    lineItemQuantity: number;
    lineItemProductName: string;
    lineItemSku: string;
  }>;
export function invalidOrderLineField(line: Pick<OrderLine, "quantity" | "productName" | "sku">) {
  if (line.quantity === null || !Number.isSafeInteger(line.quantity) || line.quantity <= 0)
    return "quantity";
  if (!line.productName?.trim()) return "productName";
  if (!line.sku?.trim()) return "sku";
  return null;
}
