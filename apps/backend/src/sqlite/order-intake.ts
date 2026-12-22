import { indexPage, registerOrderSearch } from "./order-aliases.js";
import type { AcceptedOrder, OrderAppendPort } from "@lodya/core";
import type { DatabaseSync } from "node:sqlite";

import { createPurchaseWriter } from "./purchase-writer.js";
import { upgradePurchases } from "./purchase-upgrade.js";

export class SqliteOrderIntake implements OrderAppendPort {
  private readonly writeOrder;
  constructor(private readonly database: DatabaseSync) {
    registerOrderSearch(database);
    this.writeOrder = createPurchaseWriter(database, "append");
  }

  lastSync(): number | null {
    const row = this.database.prepare("SELECT through_ms FROM squarespace_sync WHERE id = 1").get();
    return row ? Number(row.through_ms) : null;
  }

  completeSync(through: number, timeZone?: string): boolean {
    const changed = upgradePurchases(this.database, timeZone);
    this.database
      .prepare(`
      INSERT INTO squarespace_sync (id, through_ms) VALUES (1, ?)
      ON CONFLICT(id) DO UPDATE SET through_ms = MAX(through_ms, excluded.through_ms)
    `)
      .run(through);
    return changed;
  }

  archive(body: string) {
    const exact = this.database
      .prepare("SELECT id FROM squarespace_responses WHERE body = ?")
      .get(body);
    if (exact) return { id: Number(exact.id), aliasesChanged: false };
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
      if (stored) return { id: Number(stored.id), aliasesChanged: false };
      const id = Number(
        this.database.prepare("INSERT INTO squarespace_responses (body) VALUES (?)").run(body)
          .lastInsertRowid,
      );
      return { id, aliasesChanged: indexPage(this.database, body) };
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
      order,
      row.first,
      order.lines.map((_, i) => row.first + i),
    );
    return "added";
  }
}
