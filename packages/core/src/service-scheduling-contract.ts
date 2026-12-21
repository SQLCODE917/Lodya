import { isPackageRule, isPurchasedDays, MAX_SERVICE_DAYS } from "./purchased-days.js";
import { jsonExchange } from "./network-contract.js";
import {
  type DemandRange,
  type DemandRow,
  type SaveServiceSchedule,
  type SaveServiceScheduleResult,
  SCHEDULE_PAGE_SIZE,
  type ScheduleDiscovery,
  type ScheduleDiscoveryQuery,
  type ScheduleCustomer,
  type ScheduleLine,
  type ServicePreview,
  type ServicePreviewResult,
  type ServiceSchedule,
  validServiceDate,
} from "./service-scheduling.js";

type Validator = (value: unknown) => boolean;

function fields(value: unknown, checks: Readonly<Record<string, Validator>>): boolean {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const record = value as Record<string, unknown>;
  const entries = Object.entries(checks);
  return (
    Object.keys(record).length === entries.length &&
    entries.every(([key, check]) => Object.hasOwn(record, key) && check(record[key]))
  );
}

const text: Validator = (value) => typeof value === "string";
const positiveInteger: Validator = (value) =>
  typeof value === "number" && Number.isSafeInteger(value) && value > 0;
const calendarDate: Validator = (value) => typeof value === "string" && validServiceDate(value);
const optional =
  (check: Validator): Validator =>
  (value) =>
    value === null || check(value);
const list =
  (check: Validator): Validator =>
  (value) =>
    Array.isArray(value) && value.every(check);
const literal =
  (expected: string): Validator =>
  (value) =>
    value === expected;

const scheduleFields = {
  lineId: positiveInteger,
  customerId: text,
  firstServiceDate: text,
  deliveryAllowance: optional((value) => typeof value === "number"),
  skippedDates: list(text),
};

function isSaveCommand(value: unknown): value is SaveServiceSchedule {
  const checks = {
    ...scheduleFields,
    expectedRevision: optional(positiveInteger),
    ...(value && typeof value === "object" && "orderRecipient" in value
      ? { orderRecipient: text }
      : {}),
  };
  return (
    fields(value, checks) ||
    fields(value, { ...checks, allocationConfirmed: (confirmed) => confirmed === true })
  );
}

export function isServiceSchedule(value: unknown): value is ServiceSchedule {
  return fields(value, {
    ...scheduleFields,
    firstServiceDate: calendarDate,
    deliveryAllowance: optional(positiveInteger),
    skippedDates: list(calendarDate),
    revision: positiveInteger,
  });
}

function isDemandRange(value: unknown): value is DemandRange {
  return fields(value, { from: text, through: text });
}

const nonnegative: Validator = (value) =>
  typeof value === "number" && Number.isSafeInteger(value) && value >= 0;

function isDiscoveryQuery(value: unknown): value is ScheduleDiscoveryQuery {
  return fields(value, {
    search: text,
    status: (status) => status === "all" || status === "review" || status === "confirmed",
    page: nonnegative,
    selectedLineId: optional(positiveInteger),
  });
}

function isDiscovery(value: unknown): value is ScheduleDiscovery {
  return fields(value, {
    lines: (lines) =>
      Array.isArray(lines) && lines.length <= SCHEDULE_PAGE_SIZE && lines.every(isScheduleLine),
    page: nonnegative,
    total: nonnegative,
    selected: optional(isScheduleLine),
    customers: list(isScheduleCustomer),
  });
}

function isScheduleCustomer(value: unknown): value is ScheduleCustomer {
  return fields(value, { customerId: text, displayName: text });
}

function isEntitlement(value: unknown): boolean {
  if (typeof value !== "object" || value === null || !("status" in value)) return false;
  const evidence: Validator = (candidate) =>
    fields(candidate, {
      origin: (origin) => origin === "workbook" || origin === "manual" || origin === "squarespace",
      rule: optional(isPackageRule),
      purchase: isPurchasedDays,
      quantity: positiveInteger,
    });
  const shaped = { evidence, requiresAllocation: (flag: unknown) => typeof flag === "boolean" };
  if (value.status === "confirmed")
    return fields(value, {
      ...shaped,
      status: literal("confirmed"),
      days: (days) => typeof days === "number" && positiveInteger(days) && days <= MAX_SERVICE_DAYS,
      reason: (reason) => reason === null,
    });
  if (value.status === "payment")
    return fields(value, {
      ...shaped,
      status: literal("payment"),
      days: (days) => days === 0,
      reason: text,
    });
  return fields(value, {
    ...shaped,
    status: (status) => status === "review" || status === "conflict" || status === "rejected",
    days: (days) => days === null,
    reason: text,
  });
}

function isScheduleLine(value: unknown): value is ScheduleLine {
  return fields(value, {
    lineId: positiveInteger,
    orderNumber: text,
    orderName: text,
    ...(value && typeof value === "object" && "otherNames" in value
      ? { otherNames: list(text) }
      : {}),
    sku: text,
    productName: text,
    quantity: positiveInteger,
    entitlement: isEntitlement,
    schedule: optional(isServiceSchedule),
  });
}

function isDemandRow(value: unknown): value is DemandRow {
  return fields(value, {
    date: calendarDate,
    customerId: optional(text),
    lineIds: list(positiveInteger),
    mealPlanDay: optional(positiveInteger),
    status: (status) =>
      status === "delivery" ||
      status === "skipped" ||
      status === "overlap" ||
      status === "sunday" ||
      status === "empty",
  });
}

function isPreview(value: unknown): value is ServicePreview {
  return fields(value, {
    customers: list(isScheduleCustomer),
    lines: list(isScheduleLine),
    demand: list(isDemandRow),
  });
}

function isRejection(value: unknown): boolean {
  return fields(value, { outcome: literal("rejected"), reason: text });
}

function isSaveResult(value: unknown): value is SaveServiceScheduleResult {
  return (
    fields(value, { outcome: literal("saved"), schedule: isServiceSchedule }) || isRejection(value)
  );
}

function isPreviewResult(value: unknown): value is ServicePreviewResult {
  return fields(value, { outcome: literal("ready"), preview: isPreview }) || isRejection(value);
}

export const SCHEDULE_DISCOVERY_CONTRACT = jsonExchange(
  "POST",
  "/api/schedule-discovery",
  "Schedule discovery",
  isDiscoveryQuery,
  isDiscovery,
);

export const SERVICE_PREVIEW_CONTRACT = jsonExchange(
  "POST",
  "/api/dated-demand",
  "Service Scheduling",
  isDemandRange,
  isPreviewResult,
);
export const SAVE_SERVICE_SCHEDULE_CONTRACT = jsonExchange(
  "PUT",
  "/api/service-schedules",
  "Service Scheduling",
  isSaveCommand,
  isSaveResult,
);
