import { isServiceSchedule, type ServiceSchedule, type ServiceSchedulePort } from "@lodya/core";
import type { DatabaseSync } from "node:sqlite";

type ScheduleRow = {
  line_id: number;
  customer_id: string;
  first_service_date: string;
  delivery_allowance: number | null;
  skipped_dates: string;
  revision: number;
};

function mapSchedule(row: ScheduleRow): ServiceSchedule {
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

  list(): readonly ServiceSchedule[] {
    const rows = this.database.prepare("SELECT * FROM service_schedules ORDER BY line_id").all();
    return (rows as unknown as ScheduleRow[]).map(mapSchedule);
  }

  find(lineId: number): ServiceSchedule | null {
    const row = this.database
      .prepare("SELECT * FROM service_schedules WHERE line_id = ?")
      .get(lineId);
    return row === undefined ? null : mapSchedule(row as ScheduleRow);
  }

  save(schedule: ServiceSchedule, expectedRevision: number | null): boolean {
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
