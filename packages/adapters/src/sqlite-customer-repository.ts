import type {
  CustomerInsertResult,
  CustomerReplaceResult,
  CustomerRepository,
} from "@lodya/application";
import type { Customer, CustomerId } from "@lodya/domain";
import type { DatabaseSync } from "node:sqlite";

import {
  mapCustomerToRows,
  mapRowsToCustomer,
  type SqliteCustomerConstraintRow,
  type SqliteCustomerRow,
} from "./sqlite-customer-mapping.js";

export class SqliteCustomerRepository implements CustomerRepository {
  constructor(private readonly database: DatabaseSync) {}

  async list(): Promise<readonly Customer[]> {
    const customerRows = this.database
      .prepare("SELECT id, display_name AS displayName FROM customers ORDER BY id")
      .all() as SqliteCustomerRow[];
    const constraintRows = this.database
      .prepare(
        "SELECT customer_id AS customerId, position, constraint_tag AS constraintTag FROM customer_constraints ORDER BY customer_id, position",
      )
      .all() as SqliteCustomerConstraintRow[];
    return customerRows.map((customerRow) =>
      mapRowsToCustomer(
        customerRow,
        constraintRows.filter((row) => row.customerId === customerRow.id),
      ),
    );
  }

  async find(id: CustomerId): Promise<Customer | null> {
    const customerRow = this.database
      .prepare("SELECT id, display_name AS displayName FROM customers WHERE id = ?")
      .get(id) as SqliteCustomerRow | undefined;
    if (customerRow === undefined) return null;
    const constraintRows = this.database
      .prepare(
        "SELECT customer_id AS customerId, position, constraint_tag AS constraintTag FROM customer_constraints WHERE customer_id = ? ORDER BY position",
      )
      .all(id) as SqliteCustomerConstraintRow[];
    return mapRowsToCustomer(customerRow, constraintRows);
  }

  async insert(customer: Customer): Promise<CustomerInsertResult> {
    const rows = mapCustomerToRows(customer);
    this.database.exec("BEGIN IMMEDIATE");
    try {
      const inserted = this.database
        .prepare("INSERT OR IGNORE INTO customers (id, display_name) VALUES (?, ?)")
        .run(rows.customer.id, rows.customer.displayName);
      if (Number(inserted.changes) === 0) {
        this.database.exec("COMMIT");
        return { kind: "conflict" };
      }
      this.insertConstraints(rows);
      this.database.exec("COMMIT");
      return { kind: "inserted" };
    } catch (error) {
      this.database.exec("ROLLBACK");
      throw error;
    }
  }

  async replace(customer: Customer): Promise<CustomerReplaceResult> {
    const rows = mapCustomerToRows(customer);
    this.database.exec("BEGIN IMMEDIATE");
    try {
      const replaced = this.database
        .prepare("UPDATE customers SET display_name = ? WHERE id = ?")
        .run(rows.customer.displayName, rows.customer.id);
      if (Number(replaced.changes) === 0) {
        this.database.exec("COMMIT");
        return { kind: "not_found" };
      }
      this.database
        .prepare("DELETE FROM customer_constraints WHERE customer_id = ?")
        .run(customer.id);
      this.insertConstraints(rows);
      this.database.exec("COMMIT");
      return { kind: "replaced" };
    } catch (error) {
      this.database.exec("ROLLBACK");
      throw error;
    }
  }

  private insertConstraints(rows: ReturnType<typeof mapCustomerToRows>): void {
    const insert = this.database.prepare(
      "INSERT INTO customer_constraints (customer_id, position, constraint_tag) VALUES (?, ?, ?)",
    );
    for (const row of rows.constraints) {
      insert.run(row.customerId, row.position, row.constraintTag);
    }
  }
}
