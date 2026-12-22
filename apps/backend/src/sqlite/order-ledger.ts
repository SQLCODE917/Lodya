import { isOrder, type Order, type OrderLedgerPort, type OrderLine } from "@lodya/core";
import type { DatabaseSync } from "node:sqlite";

type OrderRow = Readonly<{
  order_number: string;
  first_source_row: number;
  customer_email: string;
  first_name: string;
  last_name: string;
  billing_address: string;
  shipping_address: string | null;
  phone: string;
  created_on: string;
}>;

type LineRow = Readonly<{
  source_row: number;
  order_number: string;
  quantity: number;
  product_name: string;
  sku: string;
  free_tasting_delivery_date: string | null;
  delivery_day_next_week: string | null;
  healthy_meals_delivery_date: string | null;
  recurring_delivery_address: string | null;
  recurring_customer_name: string | null;
  healthy_meals_note: string | null;
  free_tasting_due_date: string | null;
}>;

export class MalformedStoredOrderError extends Error {
  readonly code = "MALFORMED_STORED_ORDER";
  constructor(readonly orderNumber: string) {
    super(`Stored Order "${orderNumber}" is invalid.`);
    this.name = "MalformedStoredOrderError";
  }
}

export function mapOrderLineRow(row: LineRow): OrderLine {
  return {
    sourceRow: row.source_row,
    quantity: row.quantity,
    productName: row.product_name,
    sku: row.sku,
    freeTastingDeliveryDate: row.free_tasting_delivery_date,
    deliveryDayNextWeek: row.delivery_day_next_week,
    healthyMealsDeliveryDate: row.healthy_meals_delivery_date,
    recurringDeliveryAddress: row.recurring_delivery_address,
    recurringCustomerName: row.recurring_customer_name,
    healthyMealsNote: row.healthy_meals_note,
    freeTastingDueDate: row.free_tasting_due_date,
  };
}

export function mapOrderRow(row: OrderRow, lines: readonly LineRow[]): Order {
  const order: Order = {
    orderNumber: row.order_number,
    firstSourceRow: row.first_source_row,
    customerEmail: row.customer_email,
    firstName: row.first_name,
    lastName: row.last_name,
    billingAddress: row.billing_address,
    shippingAddress: row.shipping_address,
    phone: row.phone,
    createdOn: row.created_on,
    lines: lines.map(mapOrderLineRow),
  };
  if (!isOrder(order)) throw new MalformedStoredOrderError(row.order_number);
  return order;
}

export class SqliteOrderLedger implements OrderLedgerPort {
  constructor(private readonly database: DatabaseSync) {}

  list(): readonly Order[] {
    const orders = this.database
      .prepare(`SELECT order_number, first_source_row, customer_email, first_name, last_name,
        billing_address, shipping_address, phone, created_on FROM orders ORDER BY first_source_row`)
      .all() as unknown as OrderRow[];
    const lines = this.database
      .prepare(`SELECT source_row, order_number, quantity, product_name, sku, free_tasting_delivery_date,
        delivery_day_next_week, healthy_meals_delivery_date, recurring_delivery_address,
        recurring_customer_name, healthy_meals_note, free_tasting_due_date FROM order_lines ORDER BY source_row`)
      .all() as unknown as LineRow[];
    const grouped = new Map<string, LineRow[]>();
    for (const line of lines) {
      const group = grouped.get(line.order_number);
      if (group) group.push(line);
      else grouped.set(line.order_number, [line]);
    }
    return orders.map((order) => mapOrderRow(order, grouped.get(order.order_number) ?? []));
  }
}
