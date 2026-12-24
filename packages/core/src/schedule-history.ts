import { exact, record, searchText } from "./order-review.js";
import { MAX_SERVICE_DAYS } from "./purchased-days.js";
import {
  orderNames,
  orderRecipientId,
  type ScheduleLine,
  type ServiceSchedule,
} from "./service-scheduling.js";
import {
  calendarOffset,
  editDelivery,
  serviceWeek,
  validServiceDate,
  type ScheduleDay,
} from "./weekly-schedule.js";

export class HistoryError extends Error {}

type HistoryRow = Readonly<{
  position: number;
  name: string;
  orderNumber: string;
  lineId: number | null;
  days: readonly ScheduleDay[];
}>;

export function parseHistory(input: unknown, today: string) {
  if (
    !record(input) ||
    !exact(input, ["monday", "rows"]) ||
    typeof input.monday !== "string" ||
    !validServiceDate(input.monday) ||
    serviceWeek(input.monday).from !== input.monday
  )
    throw new HistoryError("Choose a Monday for the historical week.");
  const week = serviceWeek(input.monday);
  if (!validServiceDate(week.through) || week.through >= today)
    throw new HistoryError("Both Mondays must be in the past.");
  if (!Array.isArray(input.rows) || !input.rows.length)
    throw new HistoryError("Supply at least one row.");
  const seen = new Set<string>();
  const rows = input.rows.map((value: unknown, index: number): HistoryRow => {
    const row = index + 1;
    if (
      !record(value) ||
      typeof value.name !== "string" ||
      !value.name.trim() ||
      !Array.isArray(value.days) ||
      value.days.length !== 8
    )
      throw new HistoryError(`Row ${row}: supply a recipient and eight cells.`);
    let orderNumber: string;
    let lineId: number | null;
    if (
      exact(value, ["name", "manualId", "days"]) &&
      typeof value.manualId === "string" &&
      /^[a-zA-Z0-9_-]{1,64}$/.test(value.manualId)
    ) {
      orderNumber = `manual:history-${value.manualId}`;
      lineId = null;
    } else if (
      exact(value, ["name", "orderNumber", "lineId", "days"]) &&
      typeof value.orderNumber === "string" &&
      value.orderNumber.trim() &&
      typeof value.lineId === "number" &&
      Number.isSafeInteger(value.lineId) &&
      value.lineId > 1
    ) {
      orderNumber = value.orderNumber;
      lineId = value.lineId;
    } else
      throw new HistoryError(`Row ${row}: identify one manual purchase or one Squarespace line.`);
    const key = lineId === null ? orderNumber : String(lineId);
    if (seen.has(key)) throw new HistoryError(`Row ${row}: repeated purchase line.`);
    seen.add(key);
    let days: readonly ScheduleDay[] = [];
    for (const [i, cell] of value.days.entries()) {
      if (cell === null) continue;
      const edited = editDelivery(days, calendarOffset(week.from, i), cell, MAX_SERVICE_DAYS);
      if ("reason" in edited) throw new HistoryError(`Row ${row}, cell ${i + 1}: ${edited.reason}`);
      days = edited;
    }
    if (!days.length) throw new HistoryError(`Row ${row}: supply at least one delivery.`);
    return { position: row, name: value.name.trim(), orderNumber, lineId, days };
  });
  return { week, rows };
}

export interface HistoryPort {
  transaction<T>(run: () => T): T;
  manual(orderNumber: string, name: string): { lineId: number; added: boolean };
  lookup(lineId: number): ScheduleLine | undefined;
  recipient(customerId: string): string | undefined;
  create(schedule: ServiceSchedule, name: string): boolean;
}

export function initializeHistory(batch: ReturnType<typeof parseHistory>, port: HistoryPort) {
  return port.transaction(() => {
    const report = { manualOrdersAdded: 0, schedulesAdded: 0, deliveriesAdded: 0, unchanged: 0 };
    for (const row of batch.rows) {
      const purchase =
        row.lineId === null
          ? port.manual(row.orderNumber, row.name)
          : { lineId: row.lineId, added: false };
      const line = port.lookup(purchase.lineId);
      const origin = row.lineId === null ? "manual" : "squarespace";
      const recipient =
        line && orderNames(line).find((name) => searchText(name) === searchText(row.name));
      if (
        !line ||
        line.orderNumber !== row.orderNumber ||
        line.entitlement.evidence.origin !== origin ||
        !recipient
      )
        throw new HistoryError(`Row ${row.position}: purchase or recipient mismatch.`);
      const previous = line.schedule;
      if (previous) {
        const existing = previous.days.filter(
          (day) => day.date >= batch.week.from && day.date <= batch.week.through,
        );
        if (
          searchText(port.recipient(previous.customerId) ?? "") !== searchText(row.name) ||
          existing.length !== row.days.length ||
          existing.some(
            (day, i) =>
              day.date !== row.days[i]?.date || day.mealPlanDay !== row.days[i]?.mealPlanDay,
          )
        )
          throw new HistoryError(`Row ${row.position}: saved schedule differs from this week.`);
        report.unchanged++;
        continue;
      }
      if (origin === "manual" && !purchase.added)
        throw new HistoryError(`Row ${row.position}: manual ID already in use.`);
      const limit = line.entitlement.days ?? MAX_SERVICE_DAYS;
      if (row.days.some((day) => (day.mealPlanDay ?? 0) > limit))
        throw new HistoryError(`Row ${row.position}: delivery exceeds the purchase limit.`);
      const schedule = {
        lineId: line.lineId,
        customerId: orderRecipientId(line.lineId),
        days: row.days,
        closed: false,
        revision: 1,
      };
      if (!port.create(schedule, recipient))
        throw new HistoryError(`Row ${row.position}: schedule or recipient already exists.`);
      if (purchase.added) report.manualOrdersAdded++;
      report.schedulesAdded++;
      report.deliveriesAdded += row.days.length;
    }
    return report;
  });
}
