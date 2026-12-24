import { DatabaseSync } from "node:sqlite";
import type { ServiceSchedule } from "@lodya/core";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
import {
  ORDER_INTAKE_SCHEMA_VERSION,
  REPORT_WINDOW_SCHEMA_VERSION,
  runMigrations,
} from "./migrations.js";
import { openDatabase } from "./open-database.js";
import { SqliteScheduleReads } from "./schedule-reads.js";
import { SqliteServiceSchedules } from "./service-schedules.js";

const proposed: ServiceSchedule = {
  lineId: 2,
  customerId: "recipient",
  days: [
    { date: "2027-01-08", mealPlanDay: 1, skipped: false },
    { date: "2027-01-09", mealPlanDay: null, skipped: true },
  ],
  closed: false,
  revision: 1,
};

it("upgrades an intake database and keeps references, revisions, and existing rows across reopen", async () => {
  const directory = await mkdtemp(join(tmpdir(), "lodya-scheduling-db-"));
  const path = join(directory, "test.sqlite");
  try {
    using database = new DatabaseSync(path);
    runMigrations(database, ORDER_INTAKE_SCHEMA_VERSION);
    database.exec(`
      INSERT INTO customers (customer_id, display_name, first_source_row, friday)
        VALUES ('recipient', 'Recipient', 2, 8);
      INSERT INTO orders (order_number, first_source_row, customer_email, first_name, last_name, billing_address, phone, created_on)
        VALUES ('SYNTHETIC-2', 2, '', 'Buyer', '', '', '', '2026-12-21T00:00:00.000Z');
      INSERT INTO order_lines (source_row, order_number, quantity, product_name, sku)
        VALUES (2, 'SYNTHETIC-2', 1, 'Meal Package', 'PACKAGE');
    `);
    runMigrations(database);
    const store = new SqliteServiceSchedules(database);
    const reads = new SqliteScheduleReads(database);
    expect(reads.exact([2])[0]?.schedule).toBeNull();
    expect(() => store.save({ ...proposed, lineId: 9 }, null)).toThrow(/FOREIGN KEY/);
    expect(() => store.save({ ...proposed, customerId: "missing" }, null)).toThrow(/FOREIGN KEY/);
    expect(store.save(proposed, null)).toBe(true);
    expect(store.save({ ...proposed, revision: 9 }, null)).toBe(false);
    expect(reads.exact([2])[0]?.schedule).toEqual(proposed);

    using reopened = await openDatabase(path);
    const secondStore = new SqliteServiceSchedules(reopened);
    const updated = {
      ...proposed,
      days: [...proposed.days, { date: "2027-01-11", mealPlanDay: 2, skipped: false }],
      revision: 2,
    };
    expect(secondStore.save(updated, 1)).toBe(true);
    expect(store.save({ ...updated, revision: 9 }, 1)).toBe(false);
    expect(reads.exact([2])[0]?.schedule).toEqual(updated);
    expect(() =>
      store.save(
        {
          ...updated,
          revision: 3,
          days: [...updated.days, { date: "2027-01-12", mealPlanDay: 2, skipped: false }],
        },
        2,
      ),
    ).toThrow(/UNIQUE/);
    expect(reads.exact([2])[0]?.schedule).toEqual(updated);
    expect(reads.candidates({ from: "2027-01-12", through: "2027-01-15" })).toEqual([]);
    const close = { lineId: 2, closed: true, expectedRevision: 2 };
    expect(secondStore.setClosed({ ...close, expectedRevision: 1 })).toBe(false);
    reopened.exec(
      "CREATE TEMP TRIGGER fail_close AFTER UPDATE OF closed ON service_schedules BEGIN SELECT RAISE(ABORT,'failed closure'); END",
    );
    expect(() => secondStore.setClosed(close)).toThrow("failed closure");
    expect(reads.exact([2])[0]?.schedule).toEqual(updated);
    reopened.exec("DROP TRIGGER fail_close");
    expect(secondStore.setClosed(close)).toBe(true);
    using afterClose = await openDatabase(path);
    expect(new SqliteScheduleReads(afterClose).exact([2])[0]?.schedule).toEqual({
      ...updated,
      revision: 3,
      closed: true,
    });
    expect(
      reopened.prepare("SELECT friday FROM customers WHERE customer_id = 'recipient'").get(),
    ).toEqual({ friday: 8 });
    expect(reopened.prepare("SELECT quantity FROM order_lines WHERE source_row = 2").get()).toEqual(
      { quantity: 1 },
    );
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

it("converts only an old finite calendar across Sunday, keeping unresolved starts blank", () => {
  using db = new DatabaseSync(":memory:");
  runMigrations(db, REPORT_WINDOW_SCHEMA_VERSION);
  db.exec(`
    INSERT INTO customers (customer_id,display_name,first_source_row) VALUES ('local','Sam',2);
    INSERT INTO orders(order_number,first_source_row,customer_email,first_name,last_name,billing_address,phone,created_on)
      VALUES ('test',2,'','Sam','','','','2026-12-01');
    INSERT INTO order_lines(source_row,order_number,quantity,product_name,sku)
      VALUES(2,'test',1,'Package','X'),(3,'test',1,'Unknown','Y');
    INSERT INTO service_schedules VALUES
      (2,'local','2026-12-18',3,'["2026-12-19","2026-12-22"]',6),
      (3,'local','2026-12-24',NULL,'["2026-12-25"]',1);
  `);
  runMigrations(db);
  runMigrations(db);
  const reads = new SqliteScheduleReads(db);
  expect(reads.exact([2])[0]?.schedule).toEqual({
    lineId: 2,
    customerId: "local",
    closed: false,
    revision: 6,
    days: [
      { date: "2026-12-18", mealPlanDay: 1, skipped: false },
      { date: "2026-12-19", mealPlanDay: null, skipped: true },
      { date: "2026-12-21", mealPlanDay: 2, skipped: false },
      { date: "2026-12-22", mealPlanDay: null, skipped: true },
      { date: "2026-12-23", mealPlanDay: 3, skipped: false },
    ],
  });
  expect(reads.exact([3])[0]?.schedule?.days).toEqual([
    { date: "2026-12-24", mealPlanDay: null, skipped: false },
    { date: "2026-12-25", mealPlanDay: null, skipped: true },
  ]);
  expect(db.prepare("PRAGMA foreign_key_check").all()).toEqual([]);
});
