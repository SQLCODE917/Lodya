import { searchText } from "./order-review.js";
import { decideScheduleEntitlement, type EntitlementDecision } from "./purchased-days.js";
import { validCalendarDate } from "./calendar-date.js";
import type { CustomerDaysPort } from "./customer-days.js";

export type ServiceSchedule = Readonly<{
  lineId: number;
  customerId: string;
  firstServiceDate: string;
  deliveryAllowance: number | null;
  skippedDates: readonly string[];
  revision: number;
}>;

export type SaveServiceSchedule = Omit<ServiceSchedule, "revision"> &
  Readonly<{
    expectedRevision: number | null;
    allocationConfirmed?: true;
    orderRecipient?: string;
  }>;

export type SaveServiceScheduleResult =
  | Readonly<{ outcome: "saved"; schedule: ServiceSchedule }>
  | Readonly<{ outcome: "rejected"; reason: string }>;

export type DemandRange = Readonly<{ from: string; through: string }>;

export type ScheduleCustomer = Readonly<{ customerId: string; displayName: string }>;

export type ScheduleLine = Readonly<{
  lineId: number;
  orderNumber: string;
  orderName: string;
  otherNames?: readonly string[];
  sku: string;
  productName: string;
  quantity: number;
  entitlement: EntitlementDecision;
  schedule: ServiceSchedule | null;
}>;

export function orderNames(line: ScheduleLine) {
  return [line.orderName, ...(line.otherNames ?? [])].filter(Boolean);
}

export function orderRecipientId(lineId: number) {
  return `order-line:${lineId}`;
}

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
  save(
    schedule: ServiceSchedule,
    expectedRevision: number | null,
    orderRecipient?: string,
  ): boolean;
}

const DAY_MS = 86_400_000;
const STALE_SCHEDULE = "This schedule changed. Reload it before saving.";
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

export const PAST_WEEK = "Previous weeks are read-only. Choose the current week or a future week.";

function changesHistory(
  previous: ServiceSchedule | null,
  next: Omit<ServiceSchedule, "revision">,
  monday: string,
) {
  if (next.firstServiceDate >= monday && (!previous || previous.firstServiceDate >= monday))
    return false;
  if (
    !previous ||
    next.firstServiceDate !== previous.firstServiceDate ||
    next.customerId !== previous.customerId ||
    next.deliveryAllowance !== previous.deliveryAllowance
  )
    return true;
  const past = (dates: readonly string[]) => dates.filter((date) => date < monday).join(",");
  return past(previous.skippedDates) !== past(next.skippedDates);
}

export async function saveServiceSchedule(
  command: SaveServiceSchedule,
  reads: Pick<ScheduleReadPort, "exact">,
  customers: Pick<CustomerDaysPort, "find">,
  schedules: ServiceSchedulePort,
  currentMonday?: string,
): Promise<SaveServiceScheduleResult> {
  const { expectedRevision, allocationConfirmed, orderRecipient, ...values } = command;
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
  const [line] = reads.exact([lineId]);
  if (line === undefined) return reject("Choose an existing Order Line.");
  const decision = decideScheduleEntitlement(line.entitlement.evidence, {
    kind: "proposed",
    allowance: deliveryAllowance,
    confirmed: allocationConfirmed === true,
    resolvesConflict: line.entitlement.status === "conflict",
  });
  if (decision.status === "rejected" || decision.status === "payment")
    return reject(decision.reason);
  if (orderRecipient !== undefined) {
    if (
      expectedRevision !== null ||
      customerId !== orderRecipientId(lineId) ||
      !orderNames(line).includes(orderRecipient)
    )
      return reject("Choose a recipient name from this Order.");
  } else if ((await customers.find(customerId)) === null)
    return reject("Choose an existing Customer.");

  const normalized = { ...values, skippedDates: [...new Set(skippedDates)].sort() };
  const previous = line.schedule;
  if (currentMonday && changesHistory(previous, normalized, currentMonday))
    return reject(PAST_WEEK);
  if (previous !== null && sameSchedule(previous, normalized)) {
    return { outcome: "saved", schedule: previous };
  }
  if ((previous?.revision ?? null) !== expectedRevision) return reject(STALE_SCHEDULE);
  const schedule = { ...normalized, revision: (expectedRevision ?? 0) + 1 };
  return schedules.save(schedule, expectedRevision, orderRecipient)
    ? { outcome: "saved", schedule }
    : reject(STALE_SCHEDULE);
}

function scheduledDay(
  date: string,
  day: number,
  line: ScheduleLine,
): (DemandRow & { customerId: string }) | null {
  const schedule = line.schedule;
  if (
    line.entitlement.status !== "confirmed" ||
    schedule === null ||
    date < schedule.firstServiceDate
  )
    return null;
  const start = dateNumber(schedule.firstServiceDate);
  const days = day - start + 1;
  const sundays = Math.floor((days + weekday(start) - 1) / 7);
  const earlierSkips = schedule.skippedDates.filter((skip) => skip < date).length;
  const mealPlanDay = days - sundays - earlierSkips;
  if (mealPlanDay > line.entitlement.days) return null;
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

export type ScheduleFilter = "all" | "review" | "confirmed";
export const SCHEDULE_PAGE_SIZE = 25;

export type ScheduleDiscoveryQuery = Readonly<{
  search: string;
  status: ScheduleFilter;
  page: number;
  selectedLineId: number | null;
}>;

export type ScheduleDiscoveryPage = Readonly<{
  lines: readonly ScheduleLine[];
  total: number;
  page: number;
  selected: ScheduleLine | null;
}>;

export type ScheduleDiscovery = ScheduleDiscoveryPage &
  Readonly<{
    customers: readonly ScheduleCustomer[];
  }>;

export interface ScheduleReadPort {
  discover(query: ScheduleDiscoveryQuery): ScheduleDiscoveryPage;
  candidates(through: string): readonly ScheduleLine[];
  exact(lineIds: readonly number[]): readonly ScheduleLine[];
}

async function scheduleCustomers(
  port: Pick<CustomerDaysPort, "list">,
): Promise<readonly ScheduleCustomer[]> {
  return [...(await port.list())]
    .sort((a, b) => a.firstSourceRow - b.firstSourceRow)
    .map(({ customerId, displayName }) => ({ customerId, displayName }));
}

export async function discoverScheduleLines(
  query: ScheduleDiscoveryQuery,
  customers: Pick<CustomerDaysPort, "list">,
  reads: Pick<ScheduleReadPort, "discover">,
): Promise<ScheduleDiscovery> {
  const found = reads.discover({
    ...query,
    search: searchText(query.search),
  });
  return { ...found, customers: await scheduleCustomers(customers) };
}

export async function previewServiceDemand(
  range: DemandRange,
  customers: Pick<CustomerDaysPort, "list">,
  reads: Pick<ScheduleReadPort, "candidates">,
): Promise<ServicePreviewResult> {
  if (!validServiceDate(range.from) || !validServiceDate(range.through))
    return { outcome: "rejected", reason: "Enter both dates for the demand preview." };
  const from = dateNumber(range.from);
  const days = dateNumber(range.through) - from + 1;
  if (days < 1 || days > MAX_PREVIEW_DAYS)
    return { outcome: "rejected", reason: "Choose an inclusive date range of 1 to 31 days." };

  const lines = reads.candidates(range.through);
  const demand = Array.from({ length: days }, (_, index) => from + index).flatMap((day) =>
    demandOn(day, lines),
  );
  return {
    outcome: "ready",
    preview: { customers: await scheduleCustomers(customers), lines, demand },
  };
}
