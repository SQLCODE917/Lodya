import { isServiceSchedule, type ServiceSchedule, type ServiceSchedulePort } from "@lodya/core";
import type { DatabaseSync } from "node:sqlite";

export type ScheduleRow = {
  line_id: number;
  customer_id: string;
  first_service_date: string;
  delivery_allowance: number | null;
  skipped_dates: string;
  revision: number;
};

export function mapSchedule(row: ScheduleRow): ServiceSchedule {
  const schedule = {
    lineId: row.line_id,
    customerId: row.customer_id,
    firstServiceDate: row.first_service_date,
    deliveryAllowance: row.delivery_allowance,
    skippedDates: JSON.parse(row.skipped_dates) as unknown,
    revision: row.revision,
  };
  if (!isServiceSchedule(schedule)) throw new Error("Stored Service Schedule is invalid.");
  return schedule;
}

export class SqliteServiceSchedules implements ServiceSchedulePort {
  constructor(private readonly database: DatabaseSync) {}

  save(
    schedule: ServiceSchedule,
    expectedRevision: number | null,
    orderRecipient?: string,
  ): boolean {
    if (orderRecipient === undefined) return this.write(schedule, expectedRevision);
    this.database.exec("BEGIN IMMEDIATE");
    try {
      const inserted = this.database
        .prepare(`
        INSERT INTO customers (customer_id, display_name, first_source_row)
        SELECT ?, ?, COALESCE(MAX(first_source_row), 1) + 1 FROM customers
        WHERE true ON CONFLICT(customer_id) DO NOTHING
      `)
        .run(schedule.customerId, orderRecipient);
      const saved = inserted.changes === 1 && this.write(schedule, expectedRevision);
      this.database.exec(saved ? "COMMIT" : "ROLLBACK");
      return saved;
    } catch (error) {
      this.database.exec("ROLLBACK");
      throw error;
    }
  }

  private write(schedule: ServiceSchedule, expectedRevision: number | null): boolean {
    const values = [
      schedule.customerId,
      schedule.firstServiceDate,
      schedule.deliveryAllowance,
      JSON.stringify(schedule.skippedDates),
      schedule.revision,
      schedule.lineId,
    ] as const;
    const result =
      expectedRevision === null
        ? this.database
            .prepare(`
          INSERT INTO service_schedules
            (customer_id, first_service_date, delivery_allowance, skipped_dates, revision, line_id)
          VALUES (?, ?, ?, ?, ?, ?)
          ON CONFLICT(line_id) DO NOTHING
        `)
            .run(...values)
        : this.database
            .prepare(`
          UPDATE service_schedules SET
            customer_id = ?, first_service_date = ?, delivery_allowance = ?, skipped_dates = ?, revision = ?
          WHERE line_id = ? AND revision = ?
        `)
            .run(...values, expectedRevision);
    return result.changes === 1;
  }
}
