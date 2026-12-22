import type { AcceptedOrder, OrderSnapshot, OrderLine } from "@lodya/core";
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

// Workbook and incoming purchases share one mapping for the columns they have in common.
// Identity, original purchase terms and upgradable facts stay separate on every write.
function snapshotWriter(db: DatabaseSync, mode: Mode) {
  const purchase = rowWriter(db, "orders", mode);
  const item = rowWriter(db, "order_lines", mode);
  return {
    header(
      order: Omit<OrderSnapshot, "lines">,
      origin: "workbook" | AcceptedOrder["origin"]["kind"],
      evidence: Values,
    ) {
      purchase(
        { order_number: order.orderNumber },
        { first_source_row: order.firstSourceRow, created_on: order.createdOn, origin },
        {
          first_name: order.firstName,
          last_name: order.lastName,
          phone: order.phone,
          customer_email: order.customerEmail,
          billing_address: order.billingAddress,
          shipping_address: order.shippingAddress,
          ...evidence,
        },
      );
    },
    line(orderNumber: string, line: OrderLine, evidence: Values) {
      item(
        { order_number: orderNumber, source_row: line.sourceRow },
        {
          quantity: line.quantity,
          product_name: line.productName,
          sku: line.sku,
          free_tasting_due_date: line.freeTastingDueDate,
        },
        {
          recurring_customer_name: line.recurringCustomerName,
          recurring_delivery_address: line.recurringDeliveryAddress,
          free_tasting_delivery_date: line.freeTastingDeliveryDate,
          delivery_day_next_week: line.deliveryDayNextWeek,
          healthy_meals_delivery_date: line.healthyMealsDeliveryDate,
          healthy_meals_note: line.healthyMealsNote,
          ...evidence,
        },
      );
    },
  };
}

export function createWorkbookOrderWriter(db: DatabaseSync) {
  const write = snapshotWriter(db, "append");
  return (order: OrderSnapshot) => {
    write.header(order, "workbook", {});
    for (const line of order.lines) write.line(order.orderNumber, line, {});
  };
}

export function createPurchaseWriter(db: DatabaseSync, mode: Mode) {
  const write = snapshotWriter(db, mode);
  return (order: AcceptedOrder, first: number, sourceRows: readonly number[]) => {
    const { origin, purchaser, shipping, summary } = order;
    const store = origin.kind === "squarespace" ? origin : null;
    write.header(
      {
        orderNumber: order.orderNumber,
        firstSourceRow: first,
        createdOn: order.createdOn,
        ...summary,
        customerEmail: purchaser.email ?? "",
        billingAddress: purchaser.address ?? "",
        shippingAddress: shipping?.address ?? null,
      },
      origin.kind,
      {
        squarespace_id: store?.externalId ?? null,
        response_id: store?.responseId ?? null,
        result_position: store?.resultPosition ?? null,
        checkout_customer_id: store?.customerId ?? null,
        payment_state: store?.paymentState ?? null,
        fulfillment_status: store?.fulfillmentStatus ?? null,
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
      write.line(
        order.orderNumber,
        {
          ...line,
          sourceRow,
          recurringCustomerName: recipient?.name ?? null,
          recurringDeliveryAddress: recipient?.address ?? null,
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
          destination_source: destination.source,
          disputed_addresses:
            destination.source === "review" ? JSON.stringify(destination.answers) : null,
          delivery_evidence: delivery ? JSON.stringify(delivery) : null,
        },
      );
    }
  };
}

export function nextOrderRow(db: DatabaseSync) {
  return Number(
    db.prepare("SELECT COALESCE(MAX(source_row), 1) + 1 AS first FROM order_lines").get()?.first,
  );
}

export function appendPendingPurchase(db: DatabaseSync, orderNumber: string, recipient: string) {
  const write = snapshotWriter(db, "append");
  const first = nextOrderRow(db);
  write.header(
    {
      orderNumber,
      firstSourceRow: first,
      customerEmail: "",
      firstName: "",
      lastName: "",
      phone: "",
      billingAddress: "",
      shippingAddress: null,
      createdOn: null,
    },
    "manual",
    {},
  );
  write.line(
    orderNumber,
    {
      sourceRow: first,
      recurringCustomerName: recipient,
      sku: null,
      quantity: null,
      productName: null,
      recurringDeliveryAddress: null,
      freeTastingDueDate: null,
      freeTastingDeliveryDate: null,
      deliveryDayNextWeek: null,
      healthyMealsDeliveryDate: null,
      healthyMealsNote: null,
    },
    { destination_source: "missing" },
  );
  return first;
}
