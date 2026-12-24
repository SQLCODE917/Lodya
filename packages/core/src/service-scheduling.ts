import { searchText } from "./order-review.js";
import { MAX_SERVICE_DAYS, type EntitlementDecision } from "./purchased-days.js";
import {
  validServiceDate,
  editDelivery,
  serviceWeek,
  type ScheduleDay,
} from "./weekly-schedule.js";
import type { CustomerDaysPort } from "./customer-days.js";

export type ServiceSchedule = Readonly<{
  lineId: number;
  customerId: string;
  days: readonly ScheduleDay[];
  revision: number;
  closed: boolean;
}>;
export type SaveServiceSchedule = Readonly<{
  lineId: number;
  customerId: string;
  date: string;
  mealPlanDay: number | null;
  expectedRevision: number | null;
  orderRecipient?: string;
}>;

export type SetScheduleClosed = Readonly<{
  lineId: number;
  closed: boolean;
  expectedRevision: number;
}>;

export type ScheduleChange = SaveServiceSchedule | SetScheduleClosed;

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
  sku: string | null;
  productName: string | null;
  quantity: number | null;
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
  customerId: string;
  lineId: number;
  mealPlanDay: number;
}>;

export type ServicePreview = Readonly<{
  today: string;
  overlaps: readonly Readonly<{ date: string; lineIds: readonly number[] }>[];
  customers: readonly ScheduleCustomer[];
  lines: readonly ScheduleLine[];
  demand: readonly DemandRow[];
}>;

export type ServicePreviewResult =
  | Readonly<{ outcome: "ready"; preview: ServicePreview }>
  | Readonly<{ outcome: "rejected"; reason: string }>;

export interface ServiceSchedulePort {
  setClosed(command: SetScheduleClosed): boolean;
  save(
    schedule: ServiceSchedule,
    expectedRevision: number | null,
    orderRecipient?: string,
    fromDate?: string,
  ): boolean;
}

const DAY_MS = 86_400_000;
const STALE_SCHEDULE = "This schedule changed. Reload it before saving.";
const MAX_PREVIEW_DAYS = 31;

function dateNumber(date: string): number {
  return Date.parse(`${date}T00:00:00.000Z`) / DAY_MS;
}

export function matchesRecipient(line: ScheduleLine, customer: ScheduleCustomer) {
  return orderNames(line).some((name) => searchText(name) === searchText(customer.displayName));
}

export async function saveServiceSchedule(
  command: ScheduleChange,
  reads: Pick<ScheduleReadPort, "exact">,
  customers: Pick<CustomerDaysPort, "find">,
  schedules: ServiceSchedulePort,
  today: string,
): Promise<SaveServiceScheduleResult> {
  const { lineId, expectedRevision } = command;
  const reject = (reason: string): SaveServiceScheduleResult => ({ outcome: "rejected", reason });
  const [line] = reads.exact([lineId]);
  if (!line) return reject("Choose an existing Order Line.");
  const previous = line.schedule;
  if ("closed" in command) {
    if (!previous) return reject("This purchase has no schedule.");
    if (previous.closed === command.closed) return { outcome: "saved", schedule: previous };
    if (previous.revision !== expectedRevision || !schedules.setClosed(command))
      return reject(STALE_SCHEDULE);
    return {
      outcome: "saved",
      schedule: { ...previous, closed: command.closed, revision: previous.revision + 1 },
    };
  }
  const { customerId, orderRecipient, date, mealPlanDay } = command;
  if (line.entitlement.status === "payment") return reject(line.entitlement.reason);
  if (validServiceDate(date) && date < today) return reject("Past deliveries are read-only.");
  if (previous) {
    if (previous.customerId !== customerId)
      return reject("This schedule belongs to a different Customer.");
  } else if (orderRecipient !== undefined) {
    if (customerId !== orderRecipientId(lineId) || !orderNames(line).includes(orderRecipient))
      return reject("Choose a recipient name from this Order.");
  } else {
    const existing = await customers.find(customerId);
    if (!existing) return reject("Choose an existing Customer.");
    if (!matchesRecipient(line, existing))
      return reject("Choose a recipient name from this Order.");
  }
  const days = editDelivery(
    previous?.days ?? [],
    date,
    mealPlanDay,
    line.entitlement.days ?? MAX_SERVICE_DAYS,
  );
  if (previous && days === previous.days) return { outcome: "saved", schedule: previous };
  if ((previous?.revision ?? null) !== expectedRevision) return reject(STALE_SCHEDULE);
  if ("reason" in days) return reject(days.reason);
  if (previous && orderRecipient !== undefined)
    return reject("This schedule already has a Customer.");
  const schedule = {
    lineId,
    customerId,
    days,
    closed: previous?.closed ?? false,
    revision: (expectedRevision ?? 0) + 1,
  };
  return schedules.save(schedule, expectedRevision, orderRecipient, date)
    ? { outcome: "saved", schedule }
    : reject(STALE_SCHEDULE);
}

function datedDemand(lines: readonly ScheduleLine[], range: DemandRange, today: string) {
  const grouped = new Map<string, DemandRow[]>();
  for (const line of lines) {
    const schedule = line.schedule;
    if (!schedule) continue;
    const { customerId } = schedule;
    for (const { date, mealPlanDay } of schedule.days) {
      if (mealPlanDay === null || date < range.from || date > range.through) continue;
      const key = date + customerId;
      const rows = grouped.get(key) ?? [];
      rows.push({ date, customerId, mealPlanDay, lineId: line.lineId });
      grouped.set(key, rows);
    }
  }
  const limits = new Map(
    lines.map((line) => [line.lineId, line.entitlement.days ?? MAX_SERVICE_DAYS]),
  );
  const demand: DemandRow[] = [];
  const overlaps: { date: string; lineIds: readonly number[] }[] = [];
  for (const rows of grouped.values()) {
    const [row] = rows;
    if (!row) continue;
    if (rows.length > 1) overlaps.push({ date: row.date, lineIds: rows.map((r) => r.lineId) });
    else if (row.date >= today && row.mealPlanDay <= (limits.get(row.lineId) ?? 0))
      demand.push(row);
  }
  demand.sort((a, b) => a.date.localeCompare(b.date) || a.lineId - b.lineId);
  return { demand, overlaps };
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
  candidates(range: DemandRange, includeOpen: boolean): readonly ScheduleLine[];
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
  today: string,
): Promise<ServicePreviewResult> {
  if (!validServiceDate(range.from) || !validServiceDate(range.through))
    return { outcome: "rejected", reason: "Enter both dates for the demand preview." };
  const from = dateNumber(range.from);
  const days = dateNumber(range.through) - from + 1;
  if (days < 1 || days > MAX_PREVIEW_DAYS)
    return { outcome: "rejected", reason: "Choose an inclusive date range of 1 to 31 days." };

  const includeOpen = range.from >= serviceWeek(today).from;
  const lines = reads.candidates(range, includeOpen).filter(({ schedule }) => {
    if (!schedule) return false;
    const { days, closed } = schedule;
    if (days.some((day) => day.date >= range.from && day.date <= range.through)) return true;
    return includeOpen && !closed && days.some((day) => day.date <= range.through);
  });
  return {
    outcome: "ready",
    preview: {
      today,
      customers: await scheduleCustomers(customers),
      lines,
      ...datedDemand(lines, range, today),
    },
  };
}
