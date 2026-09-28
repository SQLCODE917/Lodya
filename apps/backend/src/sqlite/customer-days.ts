import { isCustomer, type Customer, type CustomerDaysPort } from "@lodya/core";
import type { DatabaseSync } from "node:sqlite";

type Row = Readonly<{
  customer_id: string;
  display_name: string;
  first_source_row: number;
  monday: number | null;
  tuesday: number | null;
  wednesday: number | null;
  thursday: number | null;
  friday: number | null;
  saturday: number | null;
  sunday: number | null;
  next_monday: number | null;
}>;
export class MalformedStoredCustomerError extends Error {
  readonly code = "MALFORMED_STORED_CUSTOMER";
  constructor() {
    super("Stored Customer is invalid.");
    this.name = "MalformedStoredCustomerError";
  }
}
export function mapCustomerRow(row: Row): Customer {
  const customer: Customer = {
    customerId: row.customer_id,
    displayName: row.display_name,
    firstSourceRow: row.first_source_row,
    days: {
      monday: row.monday,
      tuesday: row.tuesday,
      wednesday: row.wednesday,
      thursday: row.thursday,
      friday: row.friday,
      saturday: row.saturday,
      sunday: row.sunday,
      nextMonday: row.next_monday,
    },
  };
  if (!isCustomer(customer)) throw new MalformedStoredCustomerError();
  return customer;
}
export class SqliteCustomerDays implements CustomerDaysPort {
  constructor(private readonly database: DatabaseSync) {}
  list() {
    return (
      this.database
        .prepare("SELECT * FROM customers ORDER BY first_source_row")
        .all() as unknown as Row[]
    ).map(mapCustomerRow);
  }
  find(customerId: string) {
    const row = this.database
      .prepare("SELECT * FROM customers WHERE customer_id = ?")
      .get(customerId) as Row | undefined;
    return row === undefined ? null : mapCustomerRow(row);
  }
  replace(customer: Customer) {
    const d = customer.days;
    const result = this.database
      .prepare(
        `UPDATE customers SET display_name = ?, monday = ?, tuesday = ?, wednesday = ?, thursday = ?, friday = ?, saturday = ?, sunday = ?, next_monday = ? WHERE customer_id = ?`,
      )
      .run(
        customer.displayName,
        d.monday,
        d.tuesday,
        d.wednesday,
        d.thursday,
        d.friday,
        d.saturday,
        d.sunday,
        d.nextMonday,
        customer.customerId,
      );
    if (result.changes !== 1) throw new Error("Customer update target disappeared.");
  }
}
