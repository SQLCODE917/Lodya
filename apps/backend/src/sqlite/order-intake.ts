import type { AcceptedOrder, Order, OrderOrigin, OrderAppendPort } from "@lodya/core";
import type { DatabaseSync } from "node:sqlite";

export function createOrderWriter(database: DatabaseSync) {
  const insertOrder = database.prepare(`
    INSERT INTO orders (
      order_number, first_source_row, customer_email, first_name, last_name,
      billing_address, shipping_address, phone, created_on, origin, squarespace_id, response_id
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insertOrderLine = database.prepare(`
    INSERT INTO order_lines (
      source_row, order_number, quantity, product_name, sku,
      free_tasting_delivery_date, delivery_day_next_week,
      healthy_meals_delivery_date, recurring_delivery_address,
      recurring_customer_name, healthy_meals_note, free_tasting_due_date
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  return (order: Order, origin?: OrderOrigin) => {
    insertOrder.run(
      order.orderNumber,
      order.firstSourceRow,
      order.customerEmail,
      order.firstName,
      order.lastName,
      order.billingAddress,
      order.shippingAddress,
      order.phone,
      order.createdOn,
      origin?.kind ?? "workbook",
      origin?.kind === "squarespace" ? origin.externalId : null,
      origin?.kind === "squarespace" ? origin.responseId : null,
    );
    for (const line of order.lines) {
      insertOrderLine.run(
        line.sourceRow,
        order.orderNumber,
        line.quantity,
        line.productName,
        line.sku,
        line.freeTastingDeliveryDate,
        line.deliveryDayNextWeek,
        line.healthyMealsDeliveryDate,
        line.recurringDeliveryAddress,
        line.recurringCustomerName,
        line.healthyMealsNote,
        line.freeTastingDueDate,
      );
    }
  };
}

export class SqliteOrderIntake implements OrderAppendPort {
  private readonly writeOrder;
  constructor(private readonly database: DatabaseSync) {
    this.writeOrder = createOrderWriter(database);
  }

  lastSync(): number | null {
    const row = this.database.prepare("SELECT through_ms FROM squarespace_sync WHERE id = 1").get();
    return row ? Number(row.through_ms) : null;
  }

  completeSync(through: number): void {
    this.database
      .prepare(`
      INSERT INTO squarespace_sync (id, through_ms) VALUES (1, ?)
      ON CONFLICT(id) DO UPDATE SET through_ms = MAX(through_ms, excluded.through_ms)
    `)
      .run(through);
  }

  archive(body: string): number {
    const exact = this.database
      .prepare("SELECT id FROM squarespace_responses WHERE body = ?")
      .get(body);
    if (exact) return Number(exact.id);
    return this.transaction(() => {
      const stored = this.database
        .prepare(`
          SELECT id FROM squarespace_responses
          WHERE CASE WHEN json_valid(body)
            THEN json_remove(body, '$.pagination.nextPageCursor', '$.pagination.nextPageUrl')
            ELSE body END
          = CASE WHEN json_valid(:body)
            THEN json_remove(:body, '$.pagination.nextPageCursor', '$.pagination.nextPageUrl')
            ELSE :body END
          ORDER BY id LIMIT 1
        `)
        .get({ body });
      if (stored) return Number(stored.id);
      return Number(
        this.database.prepare("INSERT INTO squarespace_responses (body) VALUES (?)").run(body)
          .lastInsertRowid,
      );
    });
  }

  append(order: AcceptedOrder) {
    return this.transaction(() => this.insertNew(order));
  }

  private transaction<T>(write: () => T): T {
    this.database.exec("BEGIN IMMEDIATE");
    try {
      const outcome = write();
      this.database.exec("COMMIT");
      return outcome;
    } catch (error) {
      this.database.exec("ROLLBACK");
      throw error;
    }
  }

  private insertNew(order: AcceptedOrder): "added" | "existing" | "conflict" {
    const { origin } = order;
    const externalId = origin.kind === "squarespace" ? origin.externalId : null;
    const matches = this.database
      .prepare(`
        SELECT order_number, squarespace_id FROM orders
        WHERE order_number = ? OR squarespace_id = ?
      `)
      .all(order.orderNumber, externalId);
    if (matches.length) {
      return matches.every(
        (row) =>
          row.order_number === order.orderNumber &&
          (row.squarespace_id === null || row.squarespace_id === externalId),
      )
        ? "existing"
        : "conflict";
    }
    const row = this.database
      .prepare("SELECT COALESCE(MAX(source_row), 1) + 1 AS first FROM order_lines")
      .get() as { first: number };
    this.writeOrder(
      {
        orderNumber: order.orderNumber,
        createdOn: order.createdOn,
        firstSourceRow: row.first,
        ...order.summary,
        customerEmail: order.purchaser.email ?? "",
        billingAddress: order.purchaser.address ?? "",
        shippingAddress: order.shipping?.address ?? null,
        lines: order.lines.map(
          (
            { recipient, provider: _, delivery: _delivery, destination: _destination, ...line },
            i,
          ) => ({
            ...line,
            sourceRow: row.first + i,
            recurringCustomerName: recipient?.name ?? null,
            recurringDeliveryAddress: recipient?.address ?? null,
          }),
        ),
      },
      origin,
    );
    return "added";
  }
}
