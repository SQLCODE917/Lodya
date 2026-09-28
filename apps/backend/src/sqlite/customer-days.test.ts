import { buildCustomerSeed, type CustomerDays, type CustomerDaysSourceRow } from "@lodya/core";
import { DatabaseSync } from "node:sqlite";
import { afterEach, describe, expect, it } from "vitest";

import { MalformedStoredCustomerError, SqliteCustomerDays } from "./customer-days.js";
import { runMigrations } from "./migrations.js";

const databases: DatabaseSync[] = [];
const days = (values: Partial<CustomerDays> = {}): CustomerDays => ({
  monday: null,
  tuesday: null,
  wednesday: null,
  thursday: null,
  friday: null,
  saturday: null,
  sunday: null,
  nextMonday: null,
  ...values,
});
const row = (sourceRow: number, displayName = "Same"): CustomerDaysSourceRow => ({
  sourceRow,
  displayName,
  days: days({ monday: sourceRow }),
});

function openCustomers() {
  const database = new DatabaseSync(":memory:");
  runMigrations(database);
  const customers = buildCustomerSeed([row(2), row(3)]);
  const insert = database.prepare("INSERT INTO customers VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)");
  for (const customer of customers) {
    const d = customer.days;
    insert.run(
      customer.customerId,
      customer.displayName,
      customer.firstSourceRow,
      d.monday,
      d.tuesday,
      d.wednesday,
      d.thursday,
      d.friday,
      d.saturday,
      d.sunday,
      d.nextMonday,
    );
  }
  databases.push(database);
  return { database, customers, adapter: new SqliteCustomerDays(database) };
}

afterEach(() => {
  for (const database of databases.splice(0)) database.close();
});

describe("SqliteCustomerDays", () => {
  it("maps source-ordered Customers with nonunique display names", () => {
    const { adapter, customers } = openCustomers();
    expect(adapter.list()).toEqual(customers);
    expect(adapter.find("customer:3")).toEqual(customers[1]);
    expect(adapter.find("missing")).toBeNull();
  });

  it("atomically replaces all editable fields without changing identity", () => {
    const { adapter, customers } = openCustomers();
    const existing = customers[0];
    if (existing === undefined) throw new Error("Expected a Customer fixture.");
    const updated = {
      ...existing,
      displayName: "Renamed",
      days: days({ tuesday: 8, nextMonday: 31 }),
    };
    adapter.replace(updated);
    expect(adapter.find(updated.customerId)).toEqual(updated);
    expect(() => adapter.replace({ ...updated, customerId: "missing" })).toThrow("disappeared");
  });

  it("rejects malformed stored Customers", () => {
    const { database, adapter } = openCustomers();
    database
      .prepare("UPDATE customers SET first_source_row = 1.5 WHERE customer_id = 'customer:2'")
      .run();
    expect(() => adapter.list()).toThrowError(MalformedStoredCustomerError);
  });
});
