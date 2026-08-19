import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";

import { type Customer, type CustomerId, validateCustomer } from "@lodya/domain";
import { afterEach, describe, expect, it } from "vitest";

import {
  CUSTOMER_CONSTRAINTS_MIGRATION,
  migrateCustomerConstraints,
} from "./sqlite-customer-migration.js";
import {
  CustomerMappingError,
  mapCustomerToRows,
  mapRowsToCustomer,
} from "./sqlite-customer-mapping.js";
import { openSqliteLodyaStore } from "./sqlite-lodya-store.js";
import { migrateRecipeCatalog, SqliteMigrationError } from "./sqlite-recipe-migration.js";

const ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const MISSING_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb" as CustomerId;
const directories: string[] = [];

afterEach(async () => {
  await Promise.all(directories.splice(0).map((directory) => rm(directory, { recursive: true })));
});

async function databasePath(): Promise<string> {
  const directory = await mkdtemp(join(tmpdir(), "lodya-sqlite-customer-"));
  directories.push(directory);
  return join(directory, "lodya.sqlite");
}

function customer(overrides: Partial<Omit<Customer, "id">> = {}): Customer {
  const result = validateCustomer({
    id: ID,
    displayName: "Ada Customer",
    constraints: [{ constraintTag: "NO_PORK" }, { constraintTag: "NO_LACTOSE" }],
    ...overrides,
  });
  if (result.kind === "invalid") throw new Error("test Customer is invalid");
  return result.customer;
}

describe("Customer Constraints SQLite migration", () => {
  it("migrates an empty database and an existing v1 database idempotently", () => {
    for (const startAtVersionOne of [false, true]) {
      const database = new DatabaseSync(":memory:");
      if (startAtVersionOne) migrateRecipeCatalog(database);
      migrateCustomerConstraints(database);
      migrateCustomerConstraints(database);
      expect(
        database
          .prepare("SELECT version, name FROM lodya_schema_migrations ORDER BY version")
          .all(),
      ).toEqual([
        { version: 1, name: "001_recipe_catalog" },
        { version: 2, name: CUSTOMER_CONSTRAINTS_MIGRATION.name },
      ]);
      expect(
        database
          .prepare(
            "SELECT name FROM sqlite_schema WHERE type = 'table' AND name IN ('customers', 'customer_constraints') ORDER BY name",
          )
          .all(),
      ).toEqual([{ name: "customer_constraints" }, { name: "customers" }]);
      database.close();
    }
  });

  it("rejects a changed applied migration definition", () => {
    const database = new DatabaseSync(":memory:");
    migrateCustomerConstraints(database);
    database
      .prepare("UPDATE lodya_schema_migrations SET checksum = 'changed' WHERE version = 2")
      .run();
    expect(() => migrateCustomerConstraints(database)).toThrowError(SqliteMigrationError);
    database.close();
  });

  it("rolls back a failed migration without recording version 2", () => {
    const database = new DatabaseSync(":memory:");
    migrateRecipeCatalog(database);
    database.exec("CREATE TABLE customers (id TEXT)");
    expect(() => migrateCustomerConstraints(database)).toThrow();
    expect(database.prepare("SELECT version FROM lodya_schema_migrations").all()).toEqual([
      { version: 1 },
    ]);
    database.close();
  });
});

describe("Customer SQLite mapping", () => {
  it("maps through named functions without losing Constraint order", () => {
    const expected = customer();
    const rows = mapCustomerToRows(expected);
    expect(mapRowsToCustomer(rows.customer, rows.constraints)).toEqual(expected);
  });

  it("rejects malformed Customer values passed to the row mapper", () => {
    expect(() => mapCustomerToRows({ ...customer(), displayName: "" })).toThrowError(
      CustomerMappingError,
    );
  });

  it("reports structural stored-row failures in deterministic order", () => {
    expect(() =>
      mapRowsToCustomer({ id: 1, displayName: null }, [
        { customerId: "wrong", position: 2, constraintTag: 7 },
        { customerId: "<unknown>", position: 0, constraintTag: "NO_PORK" },
      ]),
    ).toThrowError(
      new CustomerMappingError("<unknown>", [
        { path: "/id", code: "invalid_stored_type", message: "Stored value must be text." },
        {
          path: "/display_name",
          code: "invalid_stored_type",
          message: "Stored value must be text.",
        },
        {
          path: "/constraints/1/customer_id",
          code: "invalid_stored_reference",
          message: "Stored Customer Constraint must reference its Customer.",
        },
        {
          path: "/constraints/1/position",
          code: "invalid_stored_position",
          message: "Stored collection positions must be contiguous from zero.",
        },
        {
          path: "/constraints/1/constraint_tag",
          code: "invalid_stored_type",
          message: "Stored value must be text.",
        },
      ]),
    );
  });

  it("reports exact Domain issues for malformed stored values", () => {
    expect(() =>
      mapRowsToCustomer({ id: ID, displayName: " Ada " }, [
        { customerId: ID, position: 0, constraintTag: "NO_PORK" },
        { customerId: ID, position: 1, constraintTag: "NO_PORK" },
      ]),
    ).toThrowError(
      new CustomerMappingError(ID, [
        {
          path: "/display_name",
          code: "invalid_display_name",
          message: "Customer display names cannot start or end with whitespace.",
        },
        {
          path: "/constraints/1/constraint_tag",
          code: "duplicate",
          message: "Customer Constraint Tags must be unique.",
        },
      ]),
    );
  });
});

describe("SqliteCustomerRepository", () => {
  it("preserves Customer fields and Constraint order after reopen", async () => {
    const path = await databasePath();
    const expected = customer();
    const first = openSqliteLodyaStore(path);
    expect(await first.customerRepository.insert(expected)).toEqual({ kind: "inserted" });
    first.close();

    const reopened = openSqliteLodyaStore(path);
    expect(await reopened.customerRepository.find(expected.id)).toEqual(expected);
    expect(await reopened.customerRepository.list()).toEqual([expected]);
    reopened.close();
  });

  it("returns conflict and not-found outcomes", async () => {
    const store = openSqliteLodyaStore(":memory:");
    const expected = customer();
    expect(await store.customerRepository.insert(expected)).toEqual({ kind: "inserted" });
    expect(await store.customerRepository.insert(expected)).toEqual({ kind: "conflict" });
    expect(await store.customerRepository.replace({ ...expected, id: MISSING_ID })).toEqual({
      kind: "not_found",
    });
    store.close();
  });

  it("atomically replaces display name and all Constraints", async () => {
    const store = openSqliteLodyaStore(":memory:");
    const original = customer();
    const updated = customer({
      displayName: "Updated Customer",
      constraints: [{ constraintTag: "VEGAN" }],
    });
    await store.customerRepository.insert(original);
    expect(await store.customerRepository.replace(updated)).toEqual({ kind: "replaced" });
    expect(await store.customerRepository.find(updated.id)).toEqual(updated);
    store.close();
  });

  it("enforces Customer foreign keys and unique Constraint Tags", () => {
    const store = openSqliteLodyaStore(":memory:");
    expect(() =>
      store.database
        .prepare(
          "INSERT INTO customer_constraints (customer_id, position, constraint_tag) VALUES (?, 0, 'NO_PORK')",
        )
        .run(ID),
    ).toThrow(/FOREIGN KEY constraint failed/);
    store.database.prepare("INSERT INTO customers (id, display_name) VALUES (?, 'Ada')").run(ID);
    store.database
      .prepare(
        "INSERT INTO customer_constraints (customer_id, position, constraint_tag) VALUES (?, 0, 'NO_PORK')",
      )
      .run(ID);
    expect(() =>
      store.database
        .prepare(
          "INSERT INTO customer_constraints (customer_id, position, constraint_tag) VALUES (?, 1, 'NO_PORK')",
        )
        .run(ID),
    ).toThrow(/UNIQUE constraint failed/);
    store.close();
  });

  it("rejects malformed stored Customers with exact diagnostics", async () => {
    const store = openSqliteLodyaStore(":memory:");
    store.database.prepare("INSERT INTO customers (id, display_name) VALUES ('bad', 'Ada')").run();
    await expect(store.customerRepository.find("bad" as CustomerId)).rejects.toMatchObject({
      name: "CustomerMappingError",
      code: "CUSTOMER_ROW_INVALID",
      customerId: "bad",
      message: 'Stored Customer "bad" is invalid: invalid_customer_id at /id.',
    });
    store.close();
  });

  it("rolls back complete inserts and replacements when a child row fails", async () => {
    const store = openSqliteLodyaStore(":memory:");
    store.database.exec(`
      CREATE TRIGGER reject_constraint BEFORE INSERT ON customer_constraints
      BEGIN SELECT RAISE(ABORT, 'rejected constraint'); END
    `);
    await expect(store.customerRepository.insert(customer())).rejects.toThrow(
      "rejected constraint",
    );
    expect(store.database.prepare("SELECT * FROM customers").all()).toEqual([]);
    store.database.exec("DROP TRIGGER reject_constraint");

    const original = customer();
    await store.customerRepository.insert(original);
    store.database.exec(`
      CREATE TRIGGER reject_constraint BEFORE INSERT ON customer_constraints
      BEGIN SELECT RAISE(ABORT, 'rejected constraint'); END
    `);
    await expect(
      store.customerRepository.replace(customer({ displayName: "Changed" })),
    ).rejects.toThrow("rejected constraint");
    expect(await store.customerRepository.find(original.id)).toEqual(original);
    store.close();
  });
});
