import {
  isServiceSchedule,
  type ServiceSchedule,
  type SetScheduleClosed,
  type ServiceSchedulePort,
} from "@lodya/core";
import type { DatabaseSync } from "node:sqlite";

export type ScheduleRow = {
  line_id: number;
  customer_id: string;
  revision: number;
  closed: number;
  days: string;
};

export function mapSchedule(row: ScheduleRow): ServiceSchedule {
  const schedule = {
    lineId: row.line_id,
    customerId: row.customer_id,
    revision: row.revision,
    closed: row.closed === 1,
    days: JSON.parse(row.days) as unknown,
  };
  if (!isServiceSchedule(schedule)) throw new Error("Stored Service Schedule is invalid.");
  return schedule;
}

export class SqliteServiceSchedules implements ServiceSchedulePort {
  constructor(private readonly database: DatabaseSync) {}
  setClosed({ lineId, closed, expectedRevision }: SetScheduleClosed): boolean {
    return (
      this.database
        .prepare(
          "UPDATE service_schedules SET closed=?, revision=revision+1 WHERE line_id=? AND revision=?",
        )
        .run(Number(closed), lineId, expectedRevision).changes === 1
    );
  }

  save(
    schedule: ServiceSchedule,
    expectedRevision: number | null,
    orderRecipient?: string,
    fromDate = "",
  ): boolean {
    const db = this.database;
    db.exec("SAVEPOINT schedule_write");
    try {
      const created =
        orderRecipient === undefined ||
        db
          .prepare(`
            INSERT INTO customers (customer_id, display_name, first_source_row)
            SELECT ?, ?, COALESCE(MAX(first_source_row), 1) + 1 FROM customers
            WHERE true ON CONFLICT(customer_id) DO NOTHING
          `)
          .run(schedule.customerId, orderRecipient).changes === 1;
      const saved = created && this.write(schedule, expectedRevision, fromDate);
      if (!saved) db.exec("ROLLBACK TO schedule_write");
      db.exec("RELEASE schedule_write");
      return saved;
    } catch (error) {
      db.exec("ROLLBACK TO schedule_write; RELEASE schedule_write");
      throw error;
    }
  }

  private write(schedule: ServiceSchedule, expectedRevision: number | null, fromDate: string) {
    const db = this.database;
    const { lineId, customerId, revision, days } = schedule;
    const result =
      expectedRevision === null
        ? db
            .prepare(
              "INSERT INTO service_schedules(line_id,customer_id,revision,closed) VALUES(?,?,?,?) ON CONFLICT(line_id) DO NOTHING",
            )
            .run(lineId, customerId, revision, Number(schedule.closed))
        : db
            .prepare(
              "UPDATE service_schedules SET revision=? WHERE line_id=? AND customer_id=? AND revision=?",
            )
            .run(revision, lineId, customerId, expectedRevision);
    if (result.changes !== 1) return false;
    // Replace the affected suffix together so a shifted number never collides with its old date.
    db.prepare("DELETE FROM schedule_days WHERE line_id=? AND service_date>=?").run(
      lineId,
      fromDate,
    );
    const insert = db.prepare(
      "INSERT INTO schedule_days(line_id,service_date,meal_plan_day,skipped) VALUES(?,?,?,?)",
    );
    for (const day of days)
      if (day.date >= fromDate) insert.run(lineId, day.date, day.mealPlanDay, Number(day.skipped));
    return true;
  }
}
