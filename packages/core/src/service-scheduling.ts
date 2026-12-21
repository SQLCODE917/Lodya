import {
  MAX_SERVICE_DAYS,
  resolvePurchasedDays,
  type PackageRule,
  type PurchasedDays,
} from "./purchased-days.js";
import { validCalendarDate } from "./calendar-date.js";
import type { CustomerDaysPort } from "./customer-days.js";
import type { OrderLedgerPort } from "./order-ledger.js";

export type ServiceSchedule = Readonly<{
  lineId: number;
  customerId: string;
  firstServiceDate: string;
  deliveryAllowance: number | null;
  skippedDates: readonly string[];
  revision: number;
}>;

export type SaveServiceSchedule = Omit<ServiceSchedule, "revision"> &
  Readonly<{ expectedRevision: number | null; allocationConfirmed?: true }>;

export type SaveServiceScheduleResult =
  | Readonly<{ outcome: "saved"; schedule: ServiceSchedule }>
  | Readonly<{ outcome: "rejected"; reason: string }>;

export type DemandRange = Readonly<{ from: string; through: string }>;

export type ScheduleCustomer = Readonly<{ customerId: string; displayName: string }>;

export type ScheduleLine = Readonly<{
  lineId: number;
  orderNumber: string;
  orderName: string;
  sku: string;
  productName: string;
  quantity: number;
  purchase: PurchasedDays;
  schedule: ServiceSchedule | null;
  unresolved: string | null;
}>;

export type DemandRow = Readonly<{
  date: string;
  customerId: string | null;
  lineIds: readonly number[];
  mealPlanDay: number | null;
  status: "delivery" | "skipped" | "overlap" | "sunday" | "empty";
}>;

export type ServicePreview = Readonly<{
  customers: readonly ScheduleCustomer[];
  lines: readonly ScheduleLine[];
  demand: readonly DemandRow[];
}>;

export type ServicePreviewResult =
  | Readonly<{ outcome: "ready"; preview: ServicePreview }>
  | Readonly<{ outcome: "rejected"; reason: string }>;

export interface ServiceSchedulePort {
  packageRules(): ReadonlyMap<number, PackageRule>;
  list(): readonly ServiceSchedule[];
  find(lineId: number): ServiceSchedule | null;
  save(schedule: ServiceSchedule, expectedRevision: number | null): boolean;
}

const DAY_MS = 86_400_000;
const STALE_SCHEDULE = "This schedule changed. Reload it before saving.";
const MULTIPLE_UNITS = "Quantity allocation required for multiple purchased units";
const PAYMENT = "Balance payments grant no additional deliveries.";
const MAX_PREVIEW_DAYS = 31;

function dateNumber(date: string): number {
  return Date.parse(`${date}T00:00:00.000Z`) / DAY_MS;
}

function weekday(day: number): number {
  return new Date(day * DAY_MS).getUTCDay();
}

export function validServiceDate(date: string): boolean {
  return !date.startsWith("0000") && validCalendarDate(date);
}

function sameSchedule(previous: ServiceSchedule, values: Omit<ServiceSchedule, "revision">) {
  return (
    previous.customerId === values.customerId &&
    previous.firstServiceDate === values.firstServiceDate &&
    previous.deliveryAllowance === values.deliveryAllowance &&
    previous.skippedDates.length === values.skippedDates.length &&
    previous.skippedDates.every((date, index) => date === values.skippedDates[index])
  );
}

export async function saveServiceSchedule(
  command: SaveServiceSchedule,
  orders: OrderLedgerPort,
  customers: Pick<CustomerDaysPort, "find">,
  schedules: ServiceSchedulePort,
): Promise<SaveServiceScheduleResult> {
  const { expectedRevision, allocationConfirmed, ...values } = command;
  const { lineId, customerId, firstServiceDate, deliveryAllowance, skippedDates } = values;
  const reject = (reason: string): SaveServiceScheduleResult => ({ outcome: "rejected", reason });
  if (!validServiceDate(firstServiceDate) || weekday(dateNumber(firstServiceDate)) === 0) {
    return reject("Choose a first Service Date from Monday through Saturday.");
  }
  if (
    skippedDates.some(
      (date) =>
        !validServiceDate(date) || date <= firstServiceDate || weekday(dateNumber(date)) === 0,
    )
  ) {
    return reject(
      "Enter skipped dates after the first Service Date, from Monday through Saturday.",
    );
  }
  if (
    deliveryAllowance !== null &&
    (!Number.isSafeInteger(deliveryAllowance) || deliveryAllowance < 1)
  ) {
    return reject("Enter a positive whole number of confirmed deliveries or leave it blank.");
  }
  if (deliveryAllowance !== null && deliveryAllowance > MAX_SERVICE_DAYS)
    return reject("Confirm at most 40 deliveries.");
  const line = (await orders.list())
    .flatMap((order) => order.lines)
    .find((line) => line.sourceRow === lineId);
  if (line === undefined) return reject("Choose an existing Order Line.");
  const purchase = resolvePurchasedDays(schedules.packageRules().get(lineId), line.quantity);
  if (purchase.kind === "payment") return reject(PAYMENT);
  if ("days" in purchase && deliveryAllowance !== purchase.days)
    return reject(`This purchase grants ${purchase.days} deliveries.`);
  if (
    line.quantity !== 1 &&
    deliveryAllowance !== null &&
    purchase.kind !== "quantity" &&
    !allocationConfirmed
  )
    return reject(MULTIPLE_UNITS);
  if ((await customers.find(customerId)) === null) return reject("Choose an existing Customer.");

  const normalized = { ...values, skippedDates: [...new Set(skippedDates)].sort() };
  const previous = schedules.find(lineId);
  if (previous !== null && sameSchedule(previous, normalized)) {
    return { outcome: "saved", schedule: previous };
  }
  if ((previous?.revision ?? null) !== expectedRevision) return reject(STALE_SCHEDULE);
  const schedule = { ...normalized, revision: (expectedRevision ?? 0) + 1 };
  return schedules.save(schedule, expectedRevision)
    ? { outcome: "saved", schedule }
    : reject(STALE_SCHEDULE);
}

function unresolvedLine(
  purchase: PurchasedDays,
  quantity: number,
  schedule: ServiceSchedule | null,
): string | null {
  if (purchase.kind === "payment") return PAYMENT;
  if ("days" in purchase) {
    if (!schedule) return "Choose a recipient and first Service Date.";
    if (schedule.deliveryAllowance !== purchase.days)
      return "Saved days conflict with the purchase. Review and save the schedule again.";
    return null;
  }
  if (schedule?.deliveryAllowance != null)
    return schedule.deliveryAllowance > MAX_SERVICE_DAYS ? "Confirm at most 40 deliveries." : null;
  if (purchase.kind === "ambiguous")
    return "Quantity outside the package rule. Confirm the purchased days.";
  if (quantity !== 1) return MULTIPLE_UNITS;
  if (schedule === null) return "Recipient and entitlement unconfirmed";
  return "Delivery allowance unconfirmed";
}

function scheduledDay(
  date: string,
  day: number,
  line: ScheduleLine,
): (DemandRow & { customerId: string }) | null {
  const schedule = line.schedule;
  if (schedule === null || schedule.deliveryAllowance === null || date < schedule.firstServiceDate)
    return null;
  const start = dateNumber(schedule.firstServiceDate);
  const days = day - start + 1;
  const sundays = Math.floor((days + weekday(start) - 1) / 7);
  const earlierSkips = schedule.skippedDates.filter((skip) => skip < date).length;
  const mealPlanDay = days - sundays - earlierSkips;
  if (mealPlanDay > schedule.deliveryAllowance) return null;
  const skipped = schedule.skippedDates.includes(date);
  return {
    date,
    customerId: schedule.customerId,
    lineIds: [line.lineId],
    mealPlanDay: skipped ? null : mealPlanDay,
    status: skipped ? "skipped" : "delivery",
  };
}

function demandOn(day: number, lines: readonly ScheduleLine[]): readonly DemandRow[] {
  const date = new Date(day * DAY_MS).toISOString().slice(0, 10);
  const empty = { date, customerId: null, lineIds: [], mealPlanDay: null };
  if (weekday(day) === 0) return [{ ...empty, status: "sunday" }];

  const deliveries = new Map<string, DemandRow>();
  const skipped: DemandRow[] = [];
  for (const line of lines) {
    const row = scheduledDay(date, day, line);
    if (row === null) continue;
    if (row.status === "skipped") {
      skipped.push(row);
      continue;
    }
    const earlier = deliveries.get(row.customerId);
    deliveries.set(
      row.customerId,
      earlier === undefined
        ? row
        : {
            ...row,
            lineIds: [...earlier.lineIds, ...row.lineIds],
            mealPlanDay: null,
            status: "overlap",
          },
    );
  }
  const rows = [...deliveries.values(), ...skipped];
  return rows.length === 0 ? [{ ...empty, status: "empty" }] : rows;
}

export async function previewServiceDemand(
  range: DemandRange | null,
  orders: OrderLedgerPort,
  customers: Pick<CustomerDaysPort, "list">,
  schedules: ServiceSchedulePort,
): Promise<ServicePreviewResult> {
  if (range !== null && (!validServiceDate(range.from) || !validServiceDate(range.through))) {
    return { outcome: "rejected", reason: "Enter both dates for the demand preview." };
  }
  const days = range === null ? 0 : dateNumber(range.through) - dateNumber(range.from) + 1;
  if (range !== null && (days < 1 || days > MAX_PREVIEW_DAYS)) {
    return { outcome: "rejected", reason: "Choose an inclusive date range of 1 to 31 days." };
  }
  const [ledger, recipients] = await Promise.all([orders.list(), customers.list()]);
  const rules = schedules.packageRules();
  const byLine = new Map(schedules.list().map((schedule) => [schedule.lineId, schedule]));
  const lines = ledger.flatMap(({ orderNumber, firstName, lastName, lines }) =>
    lines.map(({ sourceRow: lineId, sku, productName, quantity, recurringCustomerName }) => {
      const schedule = byLine.get(lineId) ?? null;
      const purchase = resolvePurchasedDays(rules.get(lineId), quantity);
      return {
        lineId,
        orderNumber,
        orderName: [firstName, lastName, recurringCustomerName].filter(Boolean).join(" "),
        sku,
        productName,
        quantity,
        schedule,
        purchase,
        unresolved: unresolvedLine(purchase, quantity, schedule),
      };
    }),
  );
  lines.sort((a, b) => a.lineId - b.lineId);
  const confirmed = lines.filter((line) => line.unresolved === null);
  const demand =
    range === null
      ? []
      : Array.from({ length: days }, (_, index) => dateNumber(range.from) + index).flatMap((day) =>
          demandOn(day, confirmed),
        );
  return {
    outcome: "ready",
    preview: {
      customers: [...recipients]
        .sort((a, b) => a.firstSourceRow - b.firstSourceRow)
        .map(({ customerId, displayName }) => ({ customerId, displayName })),
      lines,
      demand,
    },
  };
}

export type ScheduleFilter = "all" | "review" | "confirmed";

export function findScheduleLines(
  preview: ServicePreview,
  search: string,
  status: ScheduleFilter,
): readonly ScheduleLine[] {
  const query = search.trim().toLowerCase();
  const names = new Map(
    preview.customers.map((customer) => [customer.customerId, customer.displayName]),
  );
  const matches = preview.lines.filter((line) => {
    if (status === "review" && line.unresolved === null) return false;
    if (status === "confirmed" && line.unresolved !== null) return false;
    if (!query) return true;
    const id = line.schedule?.customerId;
    return [
      line.orderNumber,
      line.orderName,
      line.sku,
      line.productName,
      String(line.lineId),
      id,
      id && names.get(id),
    ].some((value) => value?.toLowerCase().includes(query));
  });
  if (!query) return matches;
  function priority(line: ScheduleLine) {
    if (line.orderNumber.toLowerCase() === query) return 0;
    if (String(line.lineId) === query) return 1;
    return 2;
  }
  return matches.sort((a, b) => priority(a) - priority(b));
}
