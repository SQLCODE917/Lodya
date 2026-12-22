import { ORDER_ALIASES, storedNames, ORDER_NAME, registerOrderSearch } from "./order-aliases.js";
import { ADDRESS_LABEL } from "../orders/squarespace-order.js";
import {
  ledgerOrder,
  type RecipientFacts,
  type OrderRoles,
  type Dispute,
  isOrder,
  type Order,
  type OrderLedgerPort,
  type OrderReportPort,
  type OrderPage,
  type OrderQuery,
  type ReportWindow,
  FIRST_ORDERS,
  ORDERS_PER_PAGE,
  type OrderLine,
} from "@lodya/core";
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
  created_on: string | null;
  purchaser_name: string;
  purchaser_phone: string | null;
  shipping_name: string;
  shipping_phone: string | null;
  payment_state: string | null;
  fulfillment_status: string | null;
  upgrade_issue: OrderRoles["issue"];
  aliases: string | null;
  origin: string;
  result_position: number | null;
}>;

type LineRow = Readonly<{
  source_row: number;
  order_number: string;
  quantity: number | null;
  product_name: string | null;
  sku: string | null;
  free_tasting_delivery_date: string | null;
  delivery_day_next_week: string | null;
  healthy_meals_delivery_date: string | null;
  recurring_delivery_address: string | null;
  recurring_customer_name: string | null;
  healthy_meals_note: string | null;
  free_tasting_due_date: string | null;
  recipient_phone: string | null;
  recipient_email: string | null;
  recipient_disputes: string | null;
  disputed_addresses: string | null;
  delivery_evidence: string | null;
  destination_source: string | null;
}>;

export class MalformedStoredOrderError extends Error {
  readonly code = "MALFORMED_STORED_ORDER";
  constructor(readonly orderNumber: string) {
    super(`Stored Order "${orderNumber}" is invalid.`);
    this.name = "MalformedStoredOrderError";
  }
}

function mapOrderLineRow(row: LineRow): OrderLine & RecipientFacts {
  return {
    ...facts(row),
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

function facts(row: LineRow): RecipientFacts {
  const review: Dispute[] =
    row.recipient_disputes === null ? [] : JSON.parse(row.recipient_disputes);
  if (row.disputed_addresses !== null) {
    const addresses: string[] = JSON.parse(row.disputed_addresses);
    review.push({
      field: "address",
      answers: addresses.map((text) => ({ source: "line", label: ADDRESS_LABEL, text })),
    });
  }
  if (row.delivery_evidence !== null) {
    const delivery = JSON.parse(row.delivery_evidence);
    for (const field of ["weekday", "tasting"] as const) {
      const answers = delivery[`${field}s`];
      if (!Array.isArray(answers) || !["review", "missing", "resolved"].includes(delivery[field]))
        throw Error("Invalid delivery evidence");
      if (delivery[field] === "review")
        review.push({
          field,
          answers: answers.map(({ source, label, text }) => ({ source, label, text })),
        });
    }
  }
  return { recipientPhone: row.recipient_phone, recipientEmail: row.recipient_email, review };
}

function person(name: string, phone: string | null) {
  return name || phone ? { name: name || null, phone } : null;
}

function mapOrderRow(row: OrderRow, lines: readonly LineRow[]): Order {
  try {
    const order = ledgerOrder(
      {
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
        purchaser: person(row.purchaser_name, row.purchaser_phone),
        shipping: person(row.shipping_name, row.shipping_phone),
        paymentState: row.payment_state,
        fulfillmentStatus: row.fulfillment_status,
        issue:
          row.upgrade_issue ??
          (row.origin === "workbook" && row.result_position === null ? "MISSING_SOURCE" : null),
      },
      storedNames(row.aliases),
    );
    if (
      isOrder(order) &&
      lines.every(
        (line, i) =>
          line.destination_source === null ||
          line.destination_source === order.lines[i]?.destination.source,
      )
    )
      return order;
  } catch {
    /* Never include malformed private values in a diagnostic. */
  }
  throw new MalformedStoredOrderError(row.order_number);
}

export class SqliteOrderLedger implements OrderLedgerPort, OrderReportPort {
  constructor(private readonly database: DatabaseSync) {
    registerOrderSearch(database);
  }

  hasOrders() {
    return this.database.prepare("SELECT 1 FROM orders LIMIT 1").get() !== undefined;
  }

  page(query: OrderQuery = FIRST_ORDERS): OrderPage {
    // The ordinary ledger can walk the existing source-order index directly.
    if (!query.search && query.selected === null) {
      const total = Number(
        this.database.prepare("SELECT count(*) AS total FROM orders").get()?.total,
      );
      const page = Math.min(query.page, Math.max(0, Math.ceil(total / ORDERS_PER_PAGE) - 1));
      const keys = this.database
        .prepare("SELECT order_number FROM orders ORDER BY first_source_row LIMIT ? OFFSET ?")
        .all(ORDERS_PER_PAGE, page * ORDERS_PER_PAGE);
      return { total, page, orders: this.read(keys.map((row) => String(row.order_number))) };
    }
    // Rank only identities. The open line may move to a different page after sync.
    const keys = this.database
      .prepare(`
      WITH matches AS MATERIALIZED (
        SELECT order_number,row_number() OVER (ORDER BY first_source_row)-1 AS position
        FROM orders o
        WHERE :search='' OR purchase_contains(:search,${ORDER_NAME},o.order_number)
      ), bounds AS (
        SELECT count(*) AS total,coalesce(
          max(CASE WHEN order_number=(SELECT order_number FROM order_lines WHERE source_row=:selected)
              THEN CAST(position/:size AS INTEGER) END),
          min(:page,CAST((count(*)-1)/:size AS INTEGER))
        ) AS page FROM matches
      )
      SELECT order_number,total,page FROM matches CROSS JOIN bounds
      WHERE position>=page*:size AND position<(page+1)*:size ORDER BY position
    `)
      .all({
        search: query.search,
        selected: query.selected,
        page: query.page,
        size: ORDERS_PER_PAGE,
      });
    const first = keys[0];
    return first
      ? {
          total: Number(first.total),
          page: Number(first.page),
          orders: this.read(keys.map((k) => String(k.order_number))),
        }
      : { total: 0, page: 0, orders: [] };
  }

  candidates({ date, skus, from, through }: ReportWindow): readonly Order[] {
    if (!skus.length) return [];
    const query =
      date === "purchase"
        ? `SELECT order_number FROM orders o
       WHERE substr(created_on,1,10) BETWEEN :from AND :through
       AND EXISTS(SELECT 1 FROM order_lines l WHERE l.order_number=o.order_number
                  AND l.sku IN (SELECT value FROM json_each(:skus)))`
        : `SELECT DISTINCT order_number FROM order_lines
       WHERE sku IN (SELECT value FROM json_each(:skus))
         AND free_tasting_delivery_date BETWEEN :from AND :through`;
    const keys = this.database.prepare(query).all({ from, through, skus: JSON.stringify(skus) });
    return this.read(keys.map((row) => String(row.order_number)));
  }

  private read(numbers: readonly string[]): readonly Order[] {
    if (!numbers.length) return [];
    const ids = JSON.stringify(numbers);
    const orders = this.database
      .prepare(`SELECT order_number, first_source_row, customer_email, first_name, last_name,
        billing_address, shipping_address, phone, created_on,origin,result_position,
        trim(concat_ws(' ',purchaser_first_name,purchaser_last_name)) AS purchaser_name,purchaser_phone,
        trim(concat_ws(' ',shipping_first_name,shipping_last_name)) AS shipping_name,shipping_phone,
        payment_state,fulfillment_status,upgrade_issue,${ORDER_ALIASES} AS aliases FROM orders o WHERE order_number IN (SELECT value FROM json_each(?)) ORDER BY first_source_row`)
      .all(ids) as unknown as OrderRow[];
    const lines = this.database
      .prepare(`SELECT source_row, order_number, quantity, product_name, sku, free_tasting_delivery_date,
        delivery_day_next_week, healthy_meals_delivery_date, recurring_delivery_address,
        recurring_customer_name, healthy_meals_note, free_tasting_due_date,
        recipient_phone,recipient_email,recipient_disputes,destination_source,disputed_addresses,delivery_evidence FROM order_lines WHERE order_number IN (SELECT value FROM json_each(?)) ORDER BY source_row`)
      .all(ids) as unknown as LineRow[];
    const grouped = new Map<string, LineRow[]>();
    for (const line of lines) {
      const group = grouped.get(line.order_number);
      if (group) group.push(line);
      else grouped.set(line.order_number, [line]);
    }
    return orders.map((order) => mapOrderRow(order, grouped.get(order.order_number) ?? []));
  }
}
