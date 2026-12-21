import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { isDeepStrictEqual } from "node:util";
import { syncCatalog } from "../../../../apps/backend/dist/orders/catalog.js";
import { fetchOrders } from "../../../../apps/backend/dist/orders/squarespace.js";
import { SqliteCatalog } from "../../../../apps/backend/dist/sqlite/catalog.js";
import { openDatabase } from "../../../../apps/backend/dist/sqlite/open-database.js";
import { SqliteOrderIntake } from "../../../../apps/backend/dist/sqlite/order-intake.js";
import { SqliteServiceSchedules } from "../../../../apps/backend/dist/sqlite/service-schedules.js";
import rules from "../../fixtures/package-rules.json" with { type: "json" };
import { pageFiles, readPage } from "../../fixtures/squarespace/pages.mjs";
import { createSquarespaceTransport } from "../../fixtures/squarespace/transport.mjs";
import { checkScenario } from "./check-orders.mjs";
import { blockNetwork } from "./offline.mjs";
import { scenarios } from "./order-scenarios.mjs";

function snapshot(db) {
  return {
    orders: db.prepare("SELECT * FROM orders ORDER BY first_source_row").all(),
    lines: db.prepare("SELECT * FROM order_lines ORDER BY source_row").all(),
    archive: db.prepare("SELECT * FROM squarespace_responses ORDER BY id").all(),
    schedules: db.prepare("SELECT * FROM service_schedules ORDER BY line_id").all(),
    customers: db.prepare("SELECT * FROM customers ORDER BY customer_id").all(),
    catalog: db.prepare("SELECT snapshot FROM squarespace_catalog").all(),
  };
}

function verifyPurchases({ orders, lines, archive }) {
  const originals = pageFiles("getOrders").flatMap((file) => readPage("getOrders", file).result);
  const pages = new Map(archive.map(({ id, body }) => [id, JSON.parse(body).result]));
  const result = [...pages.values()].flat();
  assert.equal(result.length, originals.length);
  assert.equal(orders.length, 14);
  assert.equal(lines.length, 19);
  for (const original of originals) {
    const matches = (order) =>
      order.id === original.id && order.orderNumber === original.orderNumber;
    assert.ok(isDeepStrictEqual(result.find(matches), original), "incomplete archive record");
    const saved = orders.find((row) => row.squarespace_id === original.id);
    if (original.testmode) {
      assert.ok(!saved && !orders.some((row) => row.order_number === original.orderNumber));
      continue;
    }
    assert.ok(
      saved?.order_number === original.orderNumber && saved.origin === "squarespace",
      "purchase identity",
    );
    assert.ok(pages.get(saved.response_id).some(matches), "wrong archive reference");
    assert.ok(
      saved.customer_email === original.customerEmail && saved.created_on === original.createdOn,
      "checkout fields",
    );
    const local = lines.filter((row) => row.order_number === saved.order_number);
    assert.equal(local.length, original.lineItems.length);
    for (const [i, line] of original.lineItems.entries()) {
      const row = local[i];
      assert.equal(row.source_row, saved.first_source_row + i);
      assert.ok(
        row.sku === line.sku &&
          row.quantity === line.quantity &&
          row.product_name === line.productName,
        "purchase line mismatch",
      );
      for (const [label, field] of [
        ["姓名 Name", "recurring_customer_name"],
        ["地址 Address", "recurring_delivery_address"],
      ]) {
        const answer = line.customizations?.find((entry) => entry.label === label);
        if (answer) assert.ok(row[field] === answer.value, field);
      }
    }
  }
  assert.ok(
    result.find((o) => o.orderNumber === "203").providerExtension.source === "sample-store",
  );
  assert.equal(
    lines.find((row) => row.order_number === "501").free_tasting_delivery_date,
    "2024-11-09",
  );
  for (const scenario of scenarios) assert.equal(checkScenario(scenario, { result }, rules), null);
  return result;
}

// Report differences without turning today's omissions into expected kitchen values.
function diagnose(t, result, { orders, lines }) {
  const gift = orders.find((row) => row.order_number === "403");
  const [first, second] = result.find((o) => o.orderNumber === "403").lineItems;
  const answer = (line, label) => line.customizations.find((a) => a.label === label)?.value;
  if (
    `${gift.first_name} ${gift.last_name}` === answer(first, "姓名 Name") &&
    gift.phone === answer(second, "电话 Phone")
  )
    t.diagnostic("B1 multiple recipients /lineItems/0/customizations/phone");
  const weekdays = lines.filter((l) => l.order_number === "201");
  for (const [i, day] of ["Monday", "Thursday"].entries())
    if (weekdays[i].delivery_day_next_week !== day)
      t.diagnostic(`B2 independent weekdays /lineItems/${i}/deliveryDayNextWeek`);
  if (lines.find((l) => l.order_number === "202").delivery_day_next_week === "Monday")
    t.diagnostic("B2 conflicting weekday /lineItems/0/deliveryDayNextWeek");
  if (lines.find((l) => l.order_number === "302").free_tasting_delivery_date !== "2026-02-28")
    t.diagnostic("B2 tasting dates /lineItems/0/freeTastingDeliveryDate");
}

test("production intake preserves the complete fictional store, archive links and schedule across replay", async (t) => {
  blockNetwork(t);
  const dir = await mkdtemp(join(tmpdir(), "lodya-replay-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const path = join(dir, "orders.sqlite");
  const source = createSquarespaceTransport({ pageSize: 4 });
  t.after(() => source.assertExpected());
  let before;
  for (const replay of [false, true]) {
    const db = await openDatabase(path);
    try {
      assert.deepEqual(await syncCatalog(source, new SqliteCatalog(db)), {
        status: "updated",
        products: 9,
        inventory: 9,
      });
      const report = await fetchOrders(new SqliteOrderIntake(db), source, "full");
      assert.deepEqual(report, {
        pages: 4,
        added: replay ? 0 : 14,
        existing: replay ? 14 : 0,
        testOrders: 1,
        errors: [],
        warnings: replay
          ? []
          : [
              "response 1 result[0]: lineItems[0].freeTastingDeliveryDate: corrected historical option to 2024-11-09",
            ],
      });
      if (replay) {
        assert.ok(isDeepStrictEqual(snapshot(db), before), "replay changed saved data");
        continue;
      }
      const saved = snapshot(db);
      const result = verifyPurchases(saved);
      diagnose(t, result, saved);
      const lineId = saved.lines.find((row) => row.order_number === "401").source_row;
      assert.ok(
        new SqliteServiceSchedules(db).save(
          {
            lineId,
            customerId: `order-line:${lineId}`,
            firstServiceDate: "2026-12-14",
            deliveryAllowance: 30,
            skippedDates: ["2026-12-15"],
            revision: 1,
          },
          null,
          "Vale Birch",
        ),
      );
      before = snapshot(db);
      assert.equal(before.schedules.length, 1);
    } finally {
      db.close();
    }
  }
});
