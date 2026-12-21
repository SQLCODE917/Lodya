import type { ServiceSchedule } from "@lodya/core";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
import { ORDER_INTAKE_SCHEMA_VERSION, runMigrations } from "./migrations.js";
import { openDatabase } from "./open-database.js";
import { SqliteScheduleReads } from "./schedule-reads.js";
import { SqliteServiceSchedules } from "./service-schedules.js";

const proposed: ServiceSchedule = {
  lineId: 2,
  customerId: "recipient",
  firstServiceDate: "2027-01-08",
  deliveryAllowance: null,
  skippedDates: ["2027-01-09"],
  revision: 1,
};

it("upgrades an intake database and keeps references, revisions, and existing rows across reopen", async () => {
  const directory = await mkdtemp(join(tmpdir(), "lodya-scheduling-db-"));
  const path = join(directory, "test.sqlite");
  try {
    using database = await openDatabase(path);
    database.exec(`
      DROP TABLE squarespace_catalog;
      DROP TABLE squarespace_sync;
      DROP TABLE approved_soup_placements;
      DROP TABLE service_schedules;
      DELETE FROM schema_migrations WHERE version > ${ORDER_INTAKE_SCHEMA_VERSION};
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
    expect(store.save({ ...proposed, deliveryAllowance: 9 }, null)).toBe(false);
    expect(reads.exact([2])[0]?.schedule).toEqual(proposed);

    using reopened = await openDatabase(path);
    const secondStore = new SqliteServiceSchedules(reopened);
    const updated = { ...proposed, deliveryAllowance: 4, revision: 2 };
    expect(secondStore.save(updated, 1)).toBe(true);
    expect(store.save({ ...updated, deliveryAllowance: 9 }, 1)).toBe(false);
    expect(reads.exact([2])[0]?.schedule).toEqual(updated);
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
