import {
  calendarOffset,
  MAX_SERVICE_DAYS,
  orderNames,
  matchesRecipient,
  SCHEDULE_PAGE_SIZE,
  type ScheduleDiscoveryPage,
  type ScheduleLine,
  type ScheduleCustomer,
  type ServicePreview,
  type DemandRange,
} from "@lodya/core";
import { dateLabel, weekHeading } from "../../shared/presentation/calendar.js";
import type { EditableCell } from "../../shared/presentation/editable-cell.js";

export type WeekCell = EditableCell & { readonly readOnly: boolean };

export function projectWeek(range: DemandRange, preview: ServicePreview, readOnly = false) {
  const { today } = preview;
  const dates = Array.from({ length: 8 }, (_, i) => calendarOffset(range.from, i));
  const headings = [
    "Customer name",
    ...dates.map(
      (date) =>
        `${dateLabel(date, { weekday: "long" })}\n${dateLabel(date, { month: "short", day: "numeric" })}`,
    ),
  ];
  const names = new Map(preview.customers.map((c) => [c.customerId, c.displayName]));
  const rows = preview.lines.flatMap((line) => {
    const schedule = line.schedule;
    if (!schedule) return [];
    const name = names.get(schedule.customerId) ?? line.orderName;
    const { days: limit, status, reason } = line.entitlement;
    const detail = `#${line.orderNumber} · ${status === "confirmed" ? `${limit} days` : status === "payment" ? "Payment only" : "Needs review"}`;
    const cells = dates.map((date, index): WeekCell | null => {
      if (index === 6) return null;
      const entry = schedule.days.find((day) => day.date === date);
      const overlap = preview.overlaps.some(
        (row) => row.date === date && row.lineIds.includes(line.lineId),
      );
      const value = entry?.mealPlanDay;
      return {
        recordKey: String(line.lineId),
        key: date,
        label: `${name}, ${date}, order ${line.orderNumber}, line ${line.lineId}${entry?.skipped ? ", skipped" : ""}`,
        kind: "integer",
        value: String(value ?? ""),
        readOnly: readOnly || date < today || status === "payment",
        warning: overlap
          ? "Overlapping deliveries. Review the order above."
          : limit !== null && value && value > limit
            ? reason
            : null,
      };
    });
    return [
      {
        name,
        lineId: schedule.lineId,
        closed: schedule.closed,
        action: schedule.closed ? resumeScheduling : endScheduling,
        detail,
        title: `${line.productName ?? "Package pending"} · line ${line.lineId}`,
        cells,
      },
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

const resumeScheduling = {
  label: "Resume scheduling",
  tooltip: "Show this customer in future weeks, even without scheduled meals.",
};
const endScheduling = {
  label: "End scheduling",
  tooltip:
    "Stop carrying this customer into future weeks. Scheduled meals and delivery history stay intact.",
};

function resultAction(line: ScheduleLine): { label: string; tooltip?: string } {
  if (line.entitlement.status === "payment") return { label: "Payment only" };
  if (!line.schedule) return { label: "Select" };
  if (line.schedule.closed) return resumeScheduling;
  if (line.entitlement.status !== "confirmed") return { label: "Needs review" };
  return { label: "Scheduled" };
}

export function projectResults(page: ScheduleDiscoveryPage) {
  return {
    previous: page.page > 0,
    next: (page.page + 1) * SCHEDULE_PAGE_SIZE < page.total,
    matches: page.lines.map((line) => ({
      id: line.lineId,
      name: orderNames(line).join(" / ") || "No name on order",
      detail: `#${line.orderNumber} · ${line.sku === null ? "Package pending" : `${line.productName} · ${line.sku} × ${line.quantity}`} · line ${line.lineId}`,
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
  const { schedule, entitlement } = line;
  return {
    names: schedule ? [] : orderNames(line),
    customers: customers.filter((customer) =>
      schedule ? customer.customerId === schedule.customerId : matchesRecipient(line, customer),
    ),
    schedule,
    issue: entitlement.reason,
    order: `#${line.orderNumber} · ${line.productName ?? "Package pending"} · line ${line.lineId}`,
    start,
    days: entitlement.days,
    limit: entitlement.days ?? MAX_SERVICE_DAYS,
  };
}
