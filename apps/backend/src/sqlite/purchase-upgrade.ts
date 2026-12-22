import { upgradeOrderReview } from "./order-aliases.js";
import {
  matchPurchase,
  resolveDestination,
  type MatchFailure,
  type StoredPurchase,
} from "@lodya/core";
import type { DatabaseSync } from "node:sqlite";
import { readArchive } from "../orders/archived-purchases.js";
import { purchaseCalendar } from "../orders/delivery-dates.js";
import { createPurchaseWriter } from "./purchase-writer.js";

const VERSION = 1;
export class PurchaseUpgradeError extends Error {
  readonly code = "ORDER_UPGRADE_FAILED";
  constructor() {
    super("ORDER_UPGRADE_FAILED");
  }
}

function preserveReceipts(db: DatabaseSync) {
  const { changes } = db
    .prepare(`UPDATE orders SET purchaser_first_name=NULLIF(first_name,''),
  purchaser_last_name=NULLIF(last_name,''),purchaser_phone=NULLIF(phone,'') WHERE origin='manual'`)
    .run();
  const update = db.prepare("UPDATE order_lines SET destination_source=? WHERE source_row=?");
  for (const row of db
    .prepare(`SELECT source_row,recurring_delivery_address,shipping_address
  FROM order_lines JOIN orders USING(order_number) WHERE origin='manual'`)
    .iterate()) {
    const custom = String(row.recurring_delivery_address ?? "").trim();
    const destination = resolveDestination(
      custom ? [custom] : [],
      String(row.shipping_address ?? "").trim() || null,
    );
    update.run(destination.source, Number(row.source_row));
  }
  return Number(changes);
}

function reconcile(db: DatabaseSync, timeZone: string) {
  const first = !db.prepare("SELECT 1 FROM purchase_upgrade WHERE version=?").get(VERSION);
  const latest = Number(
    db.prepare("SELECT COALESCE(MAX(id),0) AS id FROM squarespace_responses").get()?.id,
  );
  const pending = db
    .prepare(`SELECT order_number AS orderNumber,origin,created_on AS createdOn,customer_email AS customerEmail,
    first_source_row AS firstSourceRow,squarespace_id AS externalId,response_id AS responseId
   FROM orders WHERE (origin='squarespace' AND result_position IS NULL AND ?=1)
    OR (origin='workbook' AND squarespace_id IS NULL AND
     (upgrade_issue IS NULL OR (upgrade_issue='MISSING_SOURCE' AND checked_through<?)))
   ORDER BY first_source_row`)
    .all(Number(first), latest) as unknown as Omit<StoredPurchase, "lines">[];
  const manual = first ? preserveReceipts(db) : 0;
  let changed = manual > 0;
  const counts = {
    squarespace: { orders: 0, lines: 0 },
    workbook: { orders: 0, lines: 0 },
    manual,
    unresolved: {} as Partial<Record<MatchFailure, number>>,
    deliveryConflicts: 0,
  };
  if (pending.length) {
    const pages = db
      .prepare("SELECT id,body FROM squarespace_responses ORDER BY id")
      .iterate() as unknown as Iterable<{ id: number; body: string }>;
    const archive = readArchive(
      pages,
      purchaseCalendar(timeZone),
      new Set(pending.map((order) => order.orderNumber)),
    );
    const claimed = new Set(archive.disputedIds);
    for (const row of db
      .prepare("SELECT squarespace_id FROM orders WHERE squarespace_id IS NOT NULL")
      .iterate())
      claimed.add(String(row.squarespace_id));
    const lines =
      db.prepare(`SELECT source_row AS sourceRow,sku,product_name AS productName,quantity
   FROM order_lines WHERE order_number=? ORDER BY source_row`);
    const unresolved = db.prepare(
      "UPDATE orders SET upgrade_issue=?,checked_through=? WHERE order_number=?",
    );
    const write = createPurchaseWriter(db, "upgrade");
    for (const saved of pending) {
      const order = {
        ...saved,
        lines: lines.all(saved.orderNumber) as unknown as StoredPurchase["lines"],
      };
      const match = matchPurchase(
        order,
        archive.versions.get(saved.orderNumber) ?? [],
        archive.invalid(saved.orderNumber, saved.responseId),
        claimed,
      );
      if ("issue" in match) {
        // Missing source is already the displayed default for unlinked Workbook purchases.
        changed ||= match.issue !== "MISSING_SOURCE";
        counts.unresolved[match.issue] = (counts.unresolved[match.issue] ?? 0) + 1;
        unresolved.run(match.issue, latest, saved.orderNumber);
        continue;
      }
      changed = true;
      write(match.order, saved.firstSourceRow, match.sourceRows);
      claimed.add(match.order.origin.externalId);
      counts[saved.origin].orders++;
      counts[saved.origin].lines += match.sourceRows.length;
      for (const line of match.order.lines)
        counts.deliveryConflicts += [
          line.delivery.weekday,
          line.delivery.tasting,
          line.destination.source,
        ].filter((s) => s === "review").length;
    }
  }
  if (first)
    db.prepare("INSERT INTO purchase_upgrade(version,time_zone) VALUES (?,?)").run(
      VERSION,
      timeZone,
    );
  if (first || pending.length) {
    if (db.prepare("PRAGMA foreign_key_check").get()) throw new PurchaseUpgradeError();
  }
  return { changed, counts: pending.length || manual ? counts : null };
}

export function upgradePurchases(db: DatabaseSync, timeZone = "America/New_York") {
  let summary: ReturnType<typeof reconcile>;
  try {
    db.exec("BEGIN IMMEDIATE");
    summary = reconcile(db, timeZone);
    upgradeOrderReview(db, timeZone);
    db.exec("COMMIT");
  } catch {
    if (db.isTransaction) db.exec("ROLLBACK");
    throw new PurchaseUpgradeError();
  }
  if (summary.counts)
    process.stderr.write(`${JSON.stringify({ purchaseUpgrade: summary.counts })}\n`);
  return summary.changed;
}
