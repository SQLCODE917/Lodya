import {
  MAX_SERVICE_DAYS,
  SCHEDULE_PAGE_SIZE,
  type ScheduleDiscoveryPage,
  type DemandRow,
  type ScheduleCustomer,
  type ScheduleLine,
  type ServicePreview,
} from "@lodya/core";
import type { SchedulingState } from "./controller.js";

function customerLabel({ displayName, customerId }: ScheduleCustomer): string {
  return `${displayName} (${customerId})`;
}

function lineLabel(line: ScheduleLine): string {
  return [line.orderNumber, line.sku, `quantity ${line.quantity}`, `line ${line.lineId}`].join(
    " · ",
  );
}

const STATUS_LABEL: Readonly<Record<DemandRow["status"], string>> = {
  delivery: "Planned",
  skipped: "Skipped delivery",
  overlap: "Overlapping schedules. Review these Order Lines.",
  sunday: "No Sunday service",
  empty: "No demand",
};

export function projectLinePage({ lines, page: index, total }: ScheduleDiscoveryPage) {
  const start = index * SCHEDULE_PAGE_SIZE;
  return {
    lines,
    index,
    last: Math.max(0, Math.ceil(total / SCHEDULE_PAGE_SIZE) - 1),
    count: total ? `${start + 1}–${start + lines.length} of ${total}` : "No matching lines",
  };
}

export function projectScheduleEditor(state: SchedulingState, visible = state.lines) {
  const selected = state.lines.find((line) => line.lineId === state.selectedLineId);
  const schedule = selected?.schedule;
  const entitlement = selected?.entitlement;
  const purchase = entitlement?.evidence.purchase;
  const verified = purchase && "days" in purchase ? purchase.days : null;
  return {
    lines: [
      ...(selected && !visible.some((line) => line.lineId === selected.lineId)
        ? [
            {
              value: String(selected.lineId),
              label: `Current selection · ${lineLabel(selected)}`,
              selected: true,
            },
          ]
        : []),
      ...visible.map((line) => ({
        value: String(line.lineId),
        label: lineLabel(line),
        selected: line.lineId === state.selectedLineId,
      })),
    ],
    recipients: state.customers.map((customer) => ({
      value: customer.customerId,
      label: customerLabel(customer),
      selected: customer.customerId === schedule?.customerId,
    })),
    product: selected?.productName ?? "",
    unresolved: entitlement?.reason ?? "",
    start: schedule?.firstServiceDate ?? "",
    allowance: String(verified ?? schedule?.deliveryAllowance ?? ""),
    maxDeliveries: MAX_SERVICE_DAYS,
    skips: schedule?.skippedDates.join("\n") ?? "",
    selected: selected !== undefined,
    confirmation:
      entitlement?.status === "conflict"
        ? schedule?.deliveryAllowance == null
          ? `I reviewed the verified allowance of ${verified} deliveries`
          : `I reviewed the change from ${schedule.deliveryAllowance} to ${verified} deliveries`
        : entitlement?.requiresAllocation
          ? "I confirmed the total days for this recipient"
          : "",
    payment: entitlement?.status === "payment",
    verified: verified !== null,
    source:
      purchase?.kind === "fixed" ? "Days included in this package." : "Purchased quantity in days.",
  };
}

export function projectDemandTables(preview: ServicePreview, visible = preview.lines) {
  const customers = new Map(
    preview.customers.map((customer) => [customer.customerId, customerLabel(customer)]),
  );
  const lines = new Map(preview.lines.map((line) => [line.lineId, lineLabel(line)]));
  return {
    demand: preview.demand.map((row) => ({
      cells: [
        row.date,
        row.customerId === null ? "" : (customers.get(row.customerId) ?? row.customerId),
        row.mealPlanDay === null ? "" : `Day ${row.mealPlanDay}`,
        row.lineIds.map((id) => lines.get(id) ?? String(id)).join(" / "),
        STATUS_LABEL[row.status],
      ],
      warning: row.status === "overlap",
    })),
    unresolved: visible.flatMap((line) =>
      line.entitlement.reason === null
        ? []
        : [{ cells: [lineLabel(line), line.productName, line.entitlement.reason], warning: false }],
    ),
  };
}
