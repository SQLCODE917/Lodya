import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { ORDER_LEDGER_CONTRACT, previewServiceDemand } from "@lodya/core";
import { startLodyaRuntime } from "../../../../apps/backend/src/local-runtime.js";
import { runOrderImport } from "../../../../apps/backend/src/import-orders.js";
import { fetchOrders } from "../../../../apps/backend/src/orders/squarespace.js";

import { DatabaseSync } from "node:sqlite";
import { expect, it, vi } from "vitest";
import {
  runMigrations,
  CATALOG_SCHEMA_VERSION,
  SCHEDULE_CLOSURE_SCHEMA_VERSION,
} from "../../../../apps/backend/src/sqlite/migrations.js";
import { openDatabase } from "../../../../apps/backend/src/sqlite/open-database.js";
import { SqliteCustomerDays } from "../../../../apps/backend/src/sqlite/customer-days.js";
import { SqliteScheduleReads } from "../../../../apps/backend/src/sqlite/schedule-reads.js";
import { SqliteOrderIntake } from "../../../../apps/backend/src/sqlite/order-intake.js";
import { exampleOrder, checkedOrders } from "../../fixtures/squarespace/variations.mjs";
import { kitchen, provider } from "./kitchen.mjs";

function archive(db: DatabaseSync, orders: ReturnType<typeof exampleOrder>[]) {
  return Number(
    db.prepare("INSERT INTO squarespace_responses(body) VALUES(?)").run(
      JSON.stringify({
        result: checkedOrders(orders),
        pagination: { hasNextPage: false, nextPageUrl: null, nextPageCursor: null },
      }),
    ).lastInsertRowid,
  );
}
function saved(db: DatabaseSync, raw: ReturnType<typeof exampleOrder>, row: number, page?: number) {
  db.prepare(`INSERT INTO orders(order_number,first_source_row,customer_email,first_name,last_name,billing_address,phone,created_on,origin,squarespace_id,response_id)
    VALUES(?,?,?,'Old','Name','','',?,?,?,?)`).run(
    raw.orderNumber,
    row,
    raw.customerEmail,
    raw.createdOn,
    page ? "squarespace" : "workbook",
    page ? raw.id : null,
    page ?? null,
  );
  for (const [i, l] of raw.lineItems.entries())
    db.prepare(
      "INSERT INTO order_lines(source_row,order_number,quantity,product_name,sku,free_tasting_due_date) VALUES(?,?,?,?,?,'original')",
    ).run(row + i, raw.orderNumber, l.quantity, l.productName, l.sku);
}
function legacy(path: string) {
  const db = new DatabaseSync(path);
  runMigrations(db, CATALOG_SCHEMA_VERSION);
  return db;
}

it("restores repeated products using only their original response and preserves schedules", async () => {
  const { databasePath } = await kitchen();
  {
    using db = legacy(databasePath);
    const raw = exampleOrder(201);
    saved(db, raw, 8, archive(db, [exampleOrder(203), raw]));
    raw.lineItems.reverse();
    archive(db, [raw]);
    db.exec(`INSERT INTO customers(customer_id,display_name,first_source_row) VALUES('local','Guest',2);
  INSERT INTO service_schedules VALUES (8,'local','2026-02-16',3,'["2026-02-17"]',4);`);
  }
  using db = await openDatabase(databasePath);
  expect(
    db
      .prepare("SELECT healthy_meals_delivery_date AS day FROM order_lines ORDER BY source_row")
      .all(),
  ).toEqual([{ day: "2026-02-16" }, { day: "2026-02-19" }]);
  expect(
    db
      .prepare(
        "SELECT source_row,provider_line_id,provider_position,free_tasting_due_date FROM order_lines ORDER BY source_row",
      )
      .all(),
  ).toEqual(
    ["a", "b"].map((id, i) => ({
      source_row: 8 + i,
      provider_line_id: `line-201-${id}`,
      provider_position: i,
      free_tasting_due_date: "original",
    })),
  );
  expect(db.prepare("SELECT response_id,result_position FROM orders").get()).toEqual({
    response_id: 1,
    result_position: 1,
  });
  expect(db.prepare("SELECT * FROM service_schedules").get()).toEqual({
    line_id: 8,
    customer_id: "local",
    revision: 4,
    closed: 0,
  });
  const result = await previewServiceDemand(
    { from: "2026-02-16", through: "2026-02-19" },
    new SqliteCustomerDays(db),
    new SqliteScheduleReads(db),
    "2026-02-18",
  );
  if (result.outcome !== "ready") throw Error(result.reason);
  expect(result.preview.lines[0]?.schedule?.days).toEqual(
    [1, null, 2, 3].map((mealPlanDay, i) => ({
      date: `2026-02-${16 + i}`,
      mealPlanDay,
      skipped: mealPlanDay === null,
    })),
  );
  expect(result.preview.demand).toEqual(
    [2, 3].map((mealPlanDay) => ({
      date: `2026-02-${16 + mealPlanDay}`,
      customerId: "local",
      lineId: 8,
      mealPlanDay,
    })),
  );
});
function snapshot(db: DatabaseSync) {
  return [
    "orders",
    "order_lines",
    "purchase_upgrade",
    "squarespace_responses",
    "customers",
    "service_schedules",
    "schedule_days",
  ].map((t) => db.prepare(`SELECT * FROM ${t} ORDER BY rowid`).all());
}

it("keeps the complete Workbook order for review when identical rows make either pairing possible", async () => {
  const { databasePath } = await kitchen();
  {
    using db = legacy(databasePath);
    const repeated = exampleOrder(201);
    saved(db, repeated, 7);
    archive(db, [repeated]);
  }
  using db = await openDatabase(databasePath);
  expect(
    db.prepare("SELECT first_name,squarespace_id,response_id,upgrade_issue FROM orders").get(),
  ).toEqual({
    first_name: "Old",
    squarespace_id: null,
    response_id: null,
    upgrade_issue: "AMBIGUOUS_LINE",
  });
  expect(
    db.prepare("SELECT provider_line_id,delivery_day_next_week FROM order_lines").all(),
  ).toEqual(Array(2).fill({ provider_line_id: null, delivery_day_next_week: null }));
});

it("matches the kitchen date, reordered distinct lines and equivalent versions without replacing the original Workbook date", async () => {
  const { databasePath } = await kitchen();
  {
    using db = legacy(databasePath);
    const raw = exampleOrder(301);
    raw.createdOn = raw.modifiedOn = "2026-02-13T06:15:00.000Z";
    archive(db, [raw]);
    raw.lineItems.reverse();
    raw.providerExtension = { source: "changed metadata" };
    archive(db, [raw]);
    saved(db, raw, 12);
    db.exec(
      "UPDATE orders SET created_on='2026-02-12T00:00:00.000Z',customer_email=' '||customer_email||' '",
    );
  }
  using db = await openDatabase(databasePath, "America/Los_Angeles");
  expect(
    db.prepare("SELECT created_on,origin,response_id,squarespace_id FROM orders").get(),
  ).toEqual({
    created_on: "2026-02-12T00:00:00.000Z",
    origin: "workbook",
    response_id: 1,
    squarespace_id: "order-301",
  });
  expect(
    db
      .prepare(
        "SELECT source_row,provider_position,provider_line_id FROM order_lines ORDER BY source_row",
      )
      .all(),
  ).toEqual([
    { source_row: 12, provider_position: 1, provider_line_id: "line-301-b" },
    { source_row: 13, provider_position: 0, provider_line_id: "line-301-a" },
  ]);
  const before = snapshot(db);
  using reopened = await openDatabase(databasePath, "Asia/Tokyo");
  expect(snapshot(reopened)).toEqual(before);
});

it.each([
  ["missing", "MISSING_SOURCE"],
  ["invalid page", "INVALID_SOURCE"],
  ["invalid line", "INVALID_SOURCE"],
  ["invalid ID", "INVALID_SOURCE"],
  ["wrong response", "IDENTITY_MISMATCH"],
  ["time", "IDENTITY_MISMATCH"],
  ["email", "IDENTITY_MISMATCH"],
  ["different IDs", "IDENTITY_MISMATCH"],
  ["claimed", "IDENTITY_MISMATCH"],
  ["state", "AMBIGUOUS_VERSION"],
  ["changed recipient", "AMBIGUOUS_VERSION"],
  ["quantity", "LINE_MISMATCH"],
  ["position", "LINE_MISMATCH"],
  ["missing line", "LINE_MISMATCH"],
])("keeps the entire purchase intact on %s and records %s", async (fault, issue) => {
  const { databasePath } = await kitchen();
  {
    using db = legacy(databasePath);
    const raw = exampleOrder(301);
    const original = archive(db, [raw]);
    const linked = ["invalid page", "wrong response", "position", "missing line"].includes(fault);
    saved(db, raw, 12, linked ? original : undefined);
    if (fault === "missing") db.exec("DELETE FROM squarespace_responses");
    if (fault === "invalid page") db.exec("UPDATE squarespace_responses SET body='broken'");
    if (fault === "invalid line")
      db.exec(
        "UPDATE squarespace_responses SET body=json_set(body,'$.result[0].lineItems[1].quantity',0)",
      );
    if (fault === "invalid ID")
      db.exec(
        "UPDATE squarespace_responses SET body=json_remove(body,'$.result[0].lineItems[1].id')",
      );
    if (fault === "wrong response") db.exec("UPDATE orders SET squarespace_id='other'");
    if (fault === "time") db.exec("UPDATE orders SET created_on='2026-02-12T15:00:00.000Z'");
    if (fault === "email") db.exec("UPDATE orders SET customer_email='other@example.test'");
    if (fault === "different IDs") {
      raw.id = "different-purchase";
      archive(db, [raw]);
    }
    if (fault === "claimed") {
      const other = exampleOrder(203);
      other.id = raw.id;
      saved(db, other, 20, archive(db, [other]));
    }
    if (fault === "state") {
      raw.paymentState = "REFUNDED";
      archive(db, [raw]);
    }
    if (fault === "changed recipient") {
      raw.lineItems[1].customizations.push({ label: "电话 Phone", value: "555-0100" });
      archive(db, [raw]);
    }
    if (fault === "quantity") db.exec("UPDATE order_lines SET quantity=quantity+1");
    if (fault === "position") db.exec("UPDATE order_lines SET source_row=18 WHERE source_row=13");
    if (fault === "missing line") db.exec("DELETE FROM order_lines WHERE source_row=13");
  }
  using db = await openDatabase(databasePath);
  expect(
    db.prepare("SELECT first_name,upgrade_issue FROM orders WHERE order_number='301'").get(),
  ).toEqual({ first_name: "Old", upgrade_issue: issue });
  expect(
    db
      .prepare(
        "SELECT count(*) AS n FROM order_lines WHERE order_number='301' AND provider_line_id IS NOT NULL",
      )
      .get(),
  ).toEqual({ n: 0 });
});

it("rolls back every match and the marker after a later write fails, closes and restarts normally", async () => {
  const settings = await kitchen();
  const { databasePath } = settings;
  {
    using db = legacy(databasePath);
    const rows = [exampleOrder(202), exampleOrder(403)];
    const page = archive(db, rows);
    for (const [i, row] of rows.entries()) saved(db, row, 2 + i * 2, page);
    runMigrations(db);
    db.exec(`CREATE TRIGGER interrupt BEFORE UPDATE ON order_lines
    WHEN NEW.source_row=5 AND (SELECT provider_line_id FROM order_lines WHERE source_row=2) IS NOT NULL
    BEGIN SELECT RAISE(ABORT,'secret@example.test'); END`);
    expect(db.prepare("SELECT * FROM purchase_upgrade").all()).toEqual([]);
  }
  const stderr = vi.spyOn(process.stderr, "write").mockImplementation(() => true);
  try {
    await expect(startLodyaRuntime(settings)).rejects.toMatchObject({
      code: "ORDER_UPGRADE_FAILED",
      message: "ORDER_UPGRADE_FAILED",
    });
    expect(stderr).not.toHaveBeenCalled();
    {
      using db = new DatabaseSync(databasePath);
      expect(db.prepare("SELECT * FROM purchase_upgrade").all()).toEqual([]);
      expect(db.prepare("SELECT first_name,result_position FROM orders").all()).toEqual(
        Array(2).fill({ first_name: "Old", result_position: null }),
      );
      expect(
        db.prepare("SELECT * FROM order_lines WHERE provider_line_id IS NOT NULL").all(),
      ).toEqual([]);
      db.exec("DROP TRIGGER interrupt");
    }
    const runtime = await startLodyaRuntime(settings);
    try {
      expect(
        (await (await fetch(runtime.origin + ORDER_LEDGER_CONTRACT.path)).json()).orders,
      ).toMatchObject([
        {
          orderNumber: "202",
          lines: [{ healthyMealsDeliveryDate: null }, { healthyMealsDeliveryDate: "2026-02-16" }],
        },
        { orderNumber: "403", firstName: "Nova", phone: "" },
      ]);
    } finally {
      await runtime.close();
    }
    expect(stderr).toHaveBeenCalledTimes(1);
    expect(JSON.parse(String(stderr.mock.calls[0]?.[0]))).toEqual({
      purchaseUpgrade: {
        manual: 0,
        squarespace: { orders: 2, lines: 4 },
        workbook: { orders: 0, lines: 0 },
        unresolved: {},
        deliveryConflicts: 1,
      },
    });
  } finally {
    stderr.mockRestore();
  }
  using db = await openDatabase(databasePath);
  expect(db.prepare("PRAGMA foreign_key_check").all()).toEqual([]);
  expect(
    db
      .prepare(
        "SELECT recipient_email,recipient_phone,destination_source FROM order_lines WHERE source_row=5",
      )
      .get(),
  ).toEqual({
    recipient_email: "vale@example.test",
    recipient_phone: "+1 212 555 0112",
    destination_source: "line",
  });
  expect(
    JSON.parse(
      String(
        db.prepare("SELECT delivery_evidence FROM order_lines WHERE source_row=2").get()
          ?.delivery_evidence,
      ),
    ),
  ).toMatchObject({
    weekday: "review",
    weekdays: [
      { source: "line", text: "Thursday" },
      { source: "checkout", text: "Monday" },
    ],
  });
});

it.each(["squarespace", "manual"])(
  "upgrades offline before the %s command and keeps manual receipt values and stdout",
  async (command) => {
    const { databasePath, webRoot } = await kitchen();
    {
      using db = legacy(databasePath);
      const raw = exampleOrder(302);
      saved(db, raw, 5, archive(db, [raw]));
      db.exec(`INSERT INTO orders(order_number,first_source_row,customer_email,first_name,last_name,billing_address,shipping_address,phone,created_on,origin)
  VALUES('manual:302',7,'buyer@example.test','Guest','Name','Billing','Shipping','555-0100','2026-02-10T12:00:00Z','manual');
  INSERT INTO order_lines(source_row,order_number,quantity,product_name,sku,healthy_meals_note,recurring_delivery_address,healthy_meals_delivery_date)
  VALUES(7,'manual:302',2,'Product','SKU',' Exact ','Custom','2026-02-27');`);
    }
    const file = join(webRoot, "receipt.json");
    await writeFile(
      file,
      JSON.stringify({
        orderNumber: "9",
        firstName: "Another",
        createdOn: "2026-02-11T12:00:00Z",
        lines: [{ productName: "Lunch", sku: "P", quantity: 1 }],
      }),
    );
    const output: string[] = [];
    const source = command === "squarespace" ? provider({ orders: [exampleOrder(302)] }) : null;
    expect(
      await runOrderImport(
        command === "manual" ? [command, file] : [command],
        {
          LODYA_DATABASE_PATH: databasePath,
          SQUARESPACE_API_KEY: source?.apiKey ?? "",
          LODYA_TIME_ZONE: "America/Chicago",
        },
        (line) => output.push(line),
        source?.request,
      ),
    ).toBe(0);
    expect(output).toHaveLength(1);
    expect(JSON.parse(String(output[0]))).toMatchObject(
      source ? { existing: 1, added: 0 } : { outcome: "added" },
    );
    using db = await openDatabase(databasePath);
    expect(db.prepare("SELECT time_zone FROM purchase_upgrade").get()).toEqual({
      time_zone: "America/Chicago",
    });
    expect(
      db.prepare("SELECT free_tasting_delivery_date FROM order_lines WHERE source_row=5").get(),
    ).toEqual({ free_tasting_delivery_date: "2026-02-28" });
    expect(
      db
        .prepare(
          "SELECT purchaser_first_name,purchaser_phone,shipping_first_name,checkout_customer_id,squarespace_id,response_id FROM orders WHERE order_number='manual:302'",
        )
        .get(),
    ).toEqual({
      purchaser_first_name: "Guest",
      purchaser_phone: "555-0100",
      shipping_first_name: null,
      checkout_customer_id: null,
      squarespace_id: null,
      response_id: null,
    });
    expect(
      db
        .prepare(
          "SELECT destination_source,healthy_meals_note,healthy_meals_delivery_date,provider_line_id FROM order_lines WHERE source_row=7",
        )
        .get(),
    ).toEqual({
      destination_source: "line",
      healthy_meals_note: " Exact ",
      healthy_meals_delivery_date: "2026-02-27",
      provider_line_id: null,
    });
  },
);

it.each(["restart", "sync"])(
  "links a missing Workbook source on %s and never reopens a completed match",
  async (mode) => {
    const { databasePath } = await kitchen();
    const raw = exampleOrder(403);
    {
      using db = legacy(databasePath);
      saved(db, raw, 2);
    }
    {
      using db = await openDatabase(databasePath);
      expect(db.prepare("SELECT upgrade_issue FROM orders").get()?.upgrade_issue).toBe(
        "MISSING_SOURCE",
      );
      if (mode === "restart") archive(db, [raw]);
      else
        expect(
          await fetchOrders(new SqliteOrderIntake(db), provider({ orders: [raw] }), "incremental"),
        ).toMatchObject({ added: 0, existing: 1, changed: true });
    }
    using db = await openDatabase(databasePath);
    expect(
      db.prepare("SELECT first_name,origin,result_position,upgrade_issue FROM orders").get(),
    ).toEqual({ first_name: "Nova", origin: "workbook", result_position: 0, upgrade_issue: null });
    const before = snapshot(db).slice(0, 2);
    raw.paymentState = "REFUNDED";
    raw.lineItems.reverse();
    expect(
      await fetchOrders(new SqliteOrderIntake(db), provider({ orders: [raw] }), "full"),
    ).toMatchObject({ existing: 1, added: 0, changed: false });
    expect(snapshot(db).slice(0, 2)).toEqual(before);
  },
);

it.each(Array.from({ length: SCHEDULE_CLOSURE_SCHEMA_VERSION + 1 }, (_, i) => i))(
  "upgrades schema version %i, checks foreign keys and reopens without a second pass",
  async (version) => {
    const { databasePath } = await kitchen();
    {
      using db = new DatabaseSync(databasePath);
      runMigrations(db, version);
      expect(db.prepare("SELECT count(*) AS n FROM schema_migrations").get()?.n).toBe(version);
    }
    for (const zone of ["America/New_York", "Asia/Tokyo"]) {
      using db = await openDatabase(databasePath, zone);
      expect(db.prepare("PRAGMA foreign_key_check").all()).toEqual([]);
      expect(db.prepare("SELECT * FROM purchase_upgrade").all()).toEqual([
        { version: 1, time_zone: "America/New_York" },
        { version: 2, time_zone: "America/New_York" },
      ]);
    }
  },
);

it("keeps a new purchase and every store detail atomic if a later purchased line fails", async () => {
  const { databasePath } = await kitchen();
  const raw = exampleOrder(403);
  using db = await openDatabase(databasePath);
  db.exec(
    "CREATE TRIGGER stop_line BEFORE INSERT ON order_lines WHEN NEW.provider_position=1 BEGIN SELECT RAISE(ABORT,'failed write'); END",
  );
  const store = new SqliteOrderIntake(db);
  const source = provider({ orders: [raw] });
  await expect(fetchOrders(store, source, "full")).rejects.toThrow("failed write");
  expect(db.prepare("SELECT * FROM orders").all()).toEqual([]);
  expect(db.prepare("SELECT * FROM order_lines").all()).toEqual([]);
  expect(db.prepare("SELECT count(*) AS n FROM squarespace_responses").get()?.n).toBe(1);
  expect(store.lastSync()).toBeNull();
  db.exec("DROP TRIGGER stop_line");
  expect(await fetchOrders(store, source, "full")).toMatchObject({ added: 1, errors: [] });
  expect(
    db
      .prepare(
        "SELECT purchaser_first_name,shipping_first_name,checkout_customer_id,fulfillment_status,payment_state FROM orders",
      )
      .get(),
  ).toEqual({
    purchaser_first_name: "Indigo",
    shipping_first_name: "Glen",
    checkout_customer_id: "buyer-5",
    fulfillment_status: "PENDING",
    payment_state: "PAID",
  });
  expect(
    db
      .prepare("SELECT provider_line_id,recipient_email FROM order_lines ORDER BY source_row")
      .all(),
  ).toEqual([
    { provider_line_id: "line-403-a", recipient_email: "nova@example.test" },
    { provider_line_id: "line-403-b", recipient_email: "vale@example.test" },
  ]);
  expect(() =>
    db.exec("UPDATE order_lines SET provider_line_id='line-403-a' WHERE source_row=3"),
  ).toThrow(/UNIQUE/);
});

it("refuses to complete a database with a broken foreign key and reports a fixed import failure", async () => {
  const { databasePath } = await kitchen();
  {
    using db = legacy(databasePath);
    db.exec(
      "PRAGMA foreign_keys=OFF;INSERT INTO order_lines(source_row,order_number,quantity,product_name,sku) VALUES (2,'private',1,'Meal','SKU')",
    );
  }
  const log = vi.fn();
  expect(
    await runOrderImport(["manual", "unused"], { LODYA_DATABASE_PATH: databasePath }, log),
  ).toBe(1);
  expect(log.mock.calls).toEqual([["Order import failed: ORDER_UPGRADE_FAILED"]]);
  using db = new DatabaseSync(databasePath);
  expect(db.prepare("SELECT * FROM purchase_upgrade").all()).toEqual([]);
});
