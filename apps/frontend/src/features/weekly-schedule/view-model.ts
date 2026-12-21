import {
  calendarOffset,
  MAX_SERVICE_DAYS,
  orderNames,
  SCHEDULE_PAGE_SIZE,
  type ScheduleDiscoveryPage,
  type ScheduleLine,
  type ScheduleCustomer,
  type ServicePreview,
  type DemandRange,
} from "@lodya/core";
import { dateLabel, weekHeading } from "../../shared/presentation/calendar.js";
import type { EditableCell } from "../../shared/presentation/editable-cell.js";

export function projectWeek(
  range: DemandRange,
  today: string,
  preview: ServicePreview,
  readOnly = false,
) {
  const dates = Array.from({ length: 8 }, (_, i) => calendarOffset(range.from, i));
  const headings = [
    "Customer name",
    ...dates.map(
      (date) =>
        `${dateLabel(date, { weekday: "long" })}\n${dateLabel(date, { month: "short", day: "numeric" })}`,
    ),
  ];
  const names = new Map(preview.customers.map((c) => [c.customerId, c.displayName]));
  const active = new Map<number, Map<string, ServicePreview["demand"][number]>>();
  for (const row of preview.demand)
    for (const id of row.lineIds) {
      const days = active.get(id) ?? new Map();
      days.set(row.date, row);
      active.set(id, days);
    }
  const rows = preview.lines.flatMap((line) => {
    const days = active.get(line.lineId);
    const schedule = line.schedule;
    if (!days || !schedule) return [];
    const name = names.get(schedule.customerId) ?? line.orderName;
    const detail = `#${line.orderNumber} · ${schedule.deliveryAllowance} days`;
    const cells = dates.map((date, index): EditableCell | null => {
      if (index === 6) return null;
      const row = days.get(date);
      return {
        recordKey: String(line.lineId),
        key: date,
        label: `${name}, ${date}, order ${line.orderNumber}, line ${line.lineId}`,
        kind: "integer",
        value: String(row?.mealPlanDay ?? ""),
        warning:
          row?.status === "overlap" ? "Overlapping deliveries. Review the order above." : null,
      };
    });
    return [
      { name, detail, title: `${line.productName} · ${line.sku} · line ${line.lineId}`, cells },
    ];
  });
  return {
    headings,
    rows,
    readOnly,
    caption: weekHeading(range.from, range.through),
    today: dates.indexOf(today) + 2,
  };
}

function resultAction(line: ScheduleLine) {
  if (line.entitlement.status === "payment") return "Payment only";
  if (!line.schedule) return "Select";
  if (line.entitlement.status !== "confirmed") return "Needs review";
  return `Starts ${line.schedule.firstServiceDate}`;
}

export function projectResults(page: ScheduleDiscoveryPage) {
  return {
    previous: page.page > 0,
    next: (page.page + 1) * SCHEDULE_PAGE_SIZE < page.total,
    matches: page.lines.map((line) => ({
      id: line.lineId,
      name: orderNames(line).join(" / ") || "No name on order",
      detail: `#${line.orderNumber} · ${line.productName} · ${line.sku} × ${line.quantity} · line ${line.lineId}`,
      blocked: line.entitlement.status === "payment",
      action: resultAction(line),
    })),
  };
}

export function projectSchedule(
  line: ScheduleLine,
  start: string,
  customers: readonly ScheduleCustomer[] = [],
) {
  const purchase = line.entitlement.evidence.purchase;
  return {
    names: line.schedule ? [] : orderNames(line),
    customers,
    schedule: line.schedule,
    conflict: line.entitlement.status === "conflict",
    issue:
      line.entitlement.status === "conflict" || purchase.kind === "ambiguous"
        ? line.entitlement.reason
        : null,
    order: `#${line.orderNumber} · ${line.productName} · line ${line.lineId}`,
    start: line.schedule?.firstServiceDate ?? start,
    days: "days" in purchase ? purchase.days : null,
    limit: MAX_SERVICE_DAYS,
    allocate: line.entitlement.requiresAllocation,
    quantity: line.quantity,
  };
}
