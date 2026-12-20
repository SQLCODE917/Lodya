import { validCalendarDate } from "./calendar-date.js";
import { invalidOrderLineField, type Order, type OrderLine } from "./order-ledger.js";

// SQLite assigns ledger positions under the same lock as the insert.
export type IncomingOrder = Omit<Order, "firstSourceRow" | "lines"> &
  Readonly<{
    lines: readonly Omit<OrderLine, "sourceRow">[];
  }>;
export type OrderOrigin =
  | Readonly<{ kind: "manual" }>
  | Readonly<{ kind: "squarespace"; externalId: string; responseId: number }>;

export interface OrderAppendPort {
  append(order: IncomingOrder, origin: OrderOrigin): "added" | "existing" | "conflict";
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

export function appendOrder(
  order: IncomingOrder,
  origin: OrderOrigin,
  port: OrderAppendPort,
): OrderIntakeResult {
  const number = order.orderNumber.trim();
  if (!number || (origin.kind === "squarespace" && number.startsWith("manual:")))
    return { outcome: "invalid", field: "orderNumber" };
  if (!validOrderTime(order.createdOn)) return { outcome: "invalid", field: "createdOn" };
  if (!order.lines.length) return { outcome: "invalid", field: "lines" };
  for (const [i, line] of order.lines.entries()) {
    const field = invalidOrderLineField(line);
    if (field) return { outcome: "invalid", field: `lines[${i}].${field}` };
    for (const date of ["freeTastingDeliveryDate", "healthyMealsDeliveryDate"] as const) {
      if (line[date] !== null && !validCalendarDate(line[date]))
        return { outcome: "invalid", field: `lines[${i}].${date}` };
    }
  }
  const orderNumber = origin.kind === "manual" ? `manual:${number}` : number;
  return { outcome: port.append({ ...order, orderNumber }, origin) };
}
