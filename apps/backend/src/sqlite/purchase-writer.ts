import type { AcceptedOrder } from "@lodya/core";
import type { DatabaseSync, SQLInputValue, StatementSync } from "node:sqlite";

type Mode = "append" | "upgrade";
type Values = Record<string, SQLInputValue>;

// Only the fixed column names below enter SQL. All purchase data stays in bound values.
// An upgrade must update exactly one existing row, without writing its identity or purchase terms.
function rowWriter(db: DatabaseSync, table: "orders" | "order_lines", mode: Mode) {
  let statement: StatementSync | undefined;
  return (key: Values, original: Values, facts: Values) => {
    const bindings = mode === "append" ? { ...key, ...original, ...facts } : { ...key, ...facts };
    if (!statement) {
      const columns = Object.keys(bindings);
      const assignment = (column: string) => `${column}=:${column}`;
      statement = db.prepare(
        mode === "append"
          ? `INSERT INTO ${table} (${columns.join(",")}) VALUES (${columns.map((c) => `:${c}`).join(",")})`
          : `UPDATE ${table} SET ${Object.keys(facts).map(assignment).join(",")} WHERE ${Object.keys(key).map(assignment).join(" AND ")}`,
      );
    }
    if (statement.run(bindings).changes !== 1) throw Error("Purchase write failed");
  };
}

export function createPurchaseWriter(db: DatabaseSync, mode: Mode) {
  const purchase = rowWriter(db, "orders", mode);
  const item = rowWriter(db, "order_lines", mode);
  return (order: AcceptedOrder, first: number, sourceRows: readonly number[]) => {
    const { origin, purchaser, shipping, summary } = order;
    const store = origin.kind === "squarespace" ? origin : null;
    purchase(
      { order_number: order.orderNumber },
      {
        first_source_row: first,
        created_on: order.createdOn,
        origin: origin.kind,
      },
      {
        squarespace_id: store?.externalId ?? null,
        response_id: store?.responseId ?? null,
        result_position: store?.resultPosition ?? null,
        checkout_customer_id: store?.customerId ?? null,
        payment_state: store?.paymentState ?? null,
        fulfillment_status: store?.fulfillmentStatus ?? null,
        first_name: summary.firstName,
        last_name: summary.lastName,
        phone: summary.phone,
        customer_email: purchaser.email ?? "",
        billing_address: purchaser.address ?? "",
        shipping_address: shipping?.address ?? null,
        purchaser_first_name: purchaser.firstName,
        purchaser_last_name: purchaser.lastName,
        purchaser_phone: purchaser.phone,
        shipping_first_name: shipping?.firstName ?? null,
        shipping_last_name: shipping?.lastName ?? null,
        shipping_phone: shipping?.phone ?? null,
        upgrade_issue: null,
        checked_through: null,
      },
    );
    for (const [i, line] of order.lines.entries()) {
      const { provider, recipient, destination, delivery } = line;
      const sourceRow = sourceRows[i];
      if (sourceRow === undefined) throw new Error("Missing line identity");
      item(
        { order_number: order.orderNumber, source_row: sourceRow },
        {
          quantity: line.quantity,
          product_name: line.productName,
          sku: line.sku,
          free_tasting_due_date: line.freeTastingDueDate,
        },
        {
          provider_line_id: provider?.lineId ?? null,
          provider_position: provider ? i : null,
          product_id: provider?.productId ?? null,
          variant_id: provider?.variantId ?? null,
          recipient_disputes: line.recipientDisputes
            ? JSON.stringify(line.recipientDisputes)
            : null,
          recipient_phone: recipient?.phone ?? null,
          recipient_email: recipient?.email ?? null,
          recurring_customer_name: recipient?.name ?? null,
          recurring_delivery_address: recipient?.address ?? null,
          free_tasting_delivery_date: line.freeTastingDeliveryDate,
          delivery_day_next_week: line.deliveryDayNextWeek,
          healthy_meals_delivery_date: line.healthyMealsDeliveryDate,
          healthy_meals_note: line.healthyMealsNote,
          destination_source: destination.source,
          disputed_addresses:
            destination.source === "review" ? JSON.stringify(destination.answers) : null,
          delivery_evidence: delivery ? JSON.stringify(delivery) : null,
        },
      );
    }
  };
}
