import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { expect, it } from "vitest";
import { readPackageRules } from "./package-rules.js";
import { SqliteScheduleReads } from "./sqlite/schedule-reads.js";
import { openDatabase } from "./sqlite/open-database.js";

it("matches private rules only to exact Squarespace SKUs and rejects ambiguous configuration", async () => {
  const dir = await mkdtemp(join(tmpdir(), "lodya-rules-"));
  const file = join(dir, "rules.json");
  try {
    const entry = { sku: "TRIAL", rule: { kind: "quantity", min: 3, max: 10 } };
    expect(await readPackageRules(undefined)).toEqual(new Map());
    for (const body of [
      "{",
      "{}",
      JSON.stringify([entry, entry]),
      JSON.stringify([{ ...entry, sku: " " }]),
      JSON.stringify([{ ...entry, rule: { kind: "fixed", days: 0 } }]),
    ]) {
      await writeFile(file, body);
      await expect(readPackageRules(file)).rejects.toThrow(
        "Invalid package day rules. Check the SKU and day ranges.",
      );
    }
    await writeFile(file, JSON.stringify([entry]));
    using db = await openDatabase(":memory:");
    db.exec(`
      INSERT INTO squarespace_responses (id,body) VALUES (1,'{"result":[]}');
      INSERT INTO orders (order_number, first_source_row, customer_email, first_name, last_name, billing_address, phone, created_on,origin,squarespace_id,response_id)
      VALUES ('2', 2, '', 'Buyer', '', '', '', '2026-12-21T00:00:00.000Z','squarespace','shop-2',1),
             ('manual:3', 3, '', 'Buyer', '', '', '', '2026-12-21T00:00:00.000Z','manual',NULL,NULL);
      INSERT INTO order_lines (source_row,order_number,quantity,product_name,sku)
      VALUES (2,'2',5,'Package','TRIAL'), (3,'manual:3',5,'Package','TRIAL'), (4,'2',5,'Package','trial');
   `);
    const reads = new SqliteScheduleReads(db, await readPackageRules(file));
    expect(reads.exact([2, 3, 4]).map(({ entitlement }) => entitlement.evidence)).toEqual([
      {
        origin: "squarespace",
        quantity: 5,
        rule: entry.rule,
        purchase: { kind: "quantity", days: 5 },
      },
      { origin: "manual", quantity: 5, rule: null, purchase: { kind: "unknown" } },
      { origin: "squarespace", quantity: 5, rule: null, purchase: { kind: "unknown" } },
    ]);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
