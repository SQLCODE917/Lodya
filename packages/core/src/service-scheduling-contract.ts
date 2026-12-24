import { isPackageRule, isPurchasedDays, MAX_SERVICE_DAYS } from "./purchased-days.js";
import { validServiceDate } from "./weekly-schedule.js";
import { jsonExchange } from "./network-contract.js";
import {
  type DemandRange,
  type DemandRow,
  type ScheduleChange,
  type SaveServiceScheduleResult,
  SCHEDULE_PAGE_SIZE,
  type ScheduleDiscovery,
  type ScheduleDiscoveryQuery,
  type ScheduleCustomer,
  type ScheduleLine,
  type ServicePreview,
  type ServicePreviewResult,
  type ServiceSchedule,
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

const mealDay: Validator = (value) =>
  typeof value === "number" && positiveInteger(value) && value <= MAX_SERVICE_DAYS;

function isSaveCommand(value: unknown): value is ScheduleChange {
  if (
    fields(value, {
      lineId: positiveInteger,
      closed: (v) => typeof v === "boolean",
      expectedRevision: positiveInteger,
    })
  )
    return true;
  return fields(value, {
    lineId: positiveInteger,
    customerId: text,
    date: text,
    mealPlanDay: optional((v) => typeof v === "number"),
    expectedRevision: optional(positiveInteger),
    ...(value && typeof value === "object" && "orderRecipient" in value
      ? { orderRecipient: text }
      : {}),
  });
}

export function isServiceSchedule(value: unknown): value is ServiceSchedule {
  return fields(value, {
    lineId: positiveInteger,
    customerId: text,
    revision: positiveInteger,
    closed: (flag) => typeof flag === "boolean",
    days: list(
      (day) =>
        fields(day, {
          date: calendarDate,
          mealPlanDay: optional(mealDay),
          skipped: (flag) => flag === false,
        }) ||
        fields(day, {
          date: calendarDate,
          mealPlanDay: (value) => value === null,
          skipped: (flag) => flag === true,
        }),
    ),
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

const absent: Validator = (value) => value === null;
function isEntitlement(value: unknown, pending: boolean): boolean {
  if (typeof value !== "object" || value === null || !("status" in value)) return false;
  if (pending && value.status !== "review") return false;
  const evidence: Validator = (candidate) =>
    fields(candidate, {
      origin: pending
        ? literal("manual")
        : (origin) => origin === "workbook" || origin === "manual" || origin === "squarespace",
      rule: pending ? absent : optional(isPackageRule),
      purchase: pending
        ? (purchase) => fields(purchase, { kind: literal("unknown") })
        : isPurchasedDays,
      quantity: pending ? absent : positiveInteger,
    });

  if (value.status === "confirmed")
    return fields(value, {
      evidence,
      status: literal("confirmed"),
      days: mealDay,
      reason: (reason) => reason === null,
    });
  if (value.status === "payment")
    return fields(value, {
      evidence,
      status: literal("payment"),
      days: (days) => days === 0,
      reason: text,
    });
  return fields(value, {
    evidence,
    status: (status) => status === "review" || status === "conflict",
    days: value.status === "conflict" ? mealDay : (days) => days === null,
    reason: text,
  });
}

function isScheduleLine(value: unknown): value is ScheduleLine {
  const pending = !!value && typeof value === "object" && "sku" in value && value.sku === null;

  return fields(value, {
    lineId: positiveInteger,
    orderNumber: pending ? (v) => typeof v === "string" && v.startsWith("manual:") : text,
    orderName: text,
    ...(value && typeof value === "object" && "otherNames" in value
      ? { otherNames: list(text) }
      : {}),
    sku: pending ? absent : text,
    productName: pending ? absent : text,
    quantity: pending ? absent : positiveInteger,
    entitlement: (decision) => isEntitlement(decision, pending),
    schedule: optional(isServiceSchedule),
  });
}

function isDemandRow(value: unknown): value is DemandRow {
  return fields(value, {
    date: calendarDate,
    customerId: text,
    lineId: positiveInteger,
    mealPlanDay: mealDay,
  });
}

function isPreview(value: unknown): value is ServicePreview {
  return fields(value, {
    today: calendarDate,
    overlaps: list((row) => fields(row, { date: calendarDate, lineIds: list(positiveInteger) })),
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
  "Weekly schedule",
  isDemandRange,
  isPreviewResult,
);
export const SAVE_SERVICE_SCHEDULE_CONTRACT = jsonExchange(
  "PUT",
  "/api/service-schedules",
  "Weekly schedule",
  isSaveCommand,
  isSaveResult,
);
