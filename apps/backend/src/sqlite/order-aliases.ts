import { purchaseNames } from "@lodya/core";
import type { DatabaseSync } from "node:sqlite";
import { archivedDisputes, pagePurchases } from "../orders/squarespace-order.js";

// An unlinked Workbook order can use aliases only while both sides identify a unique purchase.
export const ORDER_ALIASES = `(SELECT a.names FROM order_aliases a
 WHERE a.order_number=o.order_number AND o.origin<>'manual' AND
 (a.provider_id=o.squarespace_id OR (o.squarespace_id IS NULL AND o.origin='workbook'
 AND NOT EXISTS(SELECT 1 FROM order_aliases b WHERE b.order_number=a.order_number AND b.provider_id<>a.provider_id)
 AND NOT EXISTS(SELECT 1 FROM order_aliases b WHERE b.provider_id=a.provider_id AND b.order_number<>a.order_number)
 AND NOT EXISTS(SELECT 1 FROM orders other WHERE other.squarespace_id=a.provider_id))))`;

export function storedNames(value: unknown): string[] {
  if (value === null) return [];
  const names: unknown = JSON.parse(String(value));
  if (!Array.isArray(names) || names.some((n) => typeof n !== "string"))
    throw Error("Invalid purchase names");
  return names;
}
export function indexPage(db: DatabaseSync, body: string) {
  const get = db.prepare("SELECT names FROM order_aliases WHERE order_number=? AND provider_id=?");
  const put = db.prepare(
    `INSERT INTO order_aliases VALUES(?,?,?) ON CONFLICT(order_number,provider_id) DO UPDATE SET names=excluded.names`,
  );
  const purchases = pagePurchases(body);
  for (const { number, id, names } of purchases) {
    const prior = get.get(number, id);
    const all = prior ? purchaseNames([...storedNames(prior.names), ...names]) : names;
    put.run(number, id, JSON.stringify(all));
  }
  return purchases;
}

export function upgradeOrderReview(db: DatabaseSync, timeZone: string) {
  if (db.prepare("SELECT 1 FROM purchase_upgrade WHERE version=2").get()) return;
  const matched =
    db.prepare(`SELECT l.source_row,l.provider_position,l.provider_line_id FROM orders o
 JOIN order_lines l USING(order_number)
 WHERE o.order_number=? AND o.squarespace_id=? AND o.response_id=? AND o.result_position=?`);
  const update = db.prepare("UPDATE order_lines SET recipient_disputes=? WHERE source_row=?");
  for (const page of db
    .prepare("SELECT id,body FROM squarespace_responses ORDER BY id")
    .iterate()) {
    for (const purchase of indexPage(db, String(page.body))) {
      const lines = purchase.raw.lineItems;
      for (const row of matched.all(
        purchase.number,
        purchase.id,
        Number(page.id),
        purchase.position,
      )) {
        if (!Array.isArray(lines)) throw Error("Missing purchased lines");
        const disputes = archivedDisputes(
          lines[Number(row.provider_position)],
          String(row.provider_line_id),
        );
        if (disputes) update.run(JSON.stringify(disputes), Number(row.source_row));
      }
    }
  }
  db.prepare("INSERT INTO purchase_upgrade(version,time_zone) VALUES(2,?)").run(timeZone);
}
