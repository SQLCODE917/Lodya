import type { DemandRow, ScheduleCustomer, ScheduleLine, ServicePreview } from "@lodya/core";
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

export function projectScheduleEditor(state: SchedulingState) {
  const selected = state.preview.lines.find((line) => line.lineId === state.selectedLineId);
  const schedule = selected?.schedule;
  return {
    lines: state.preview.lines.map((line) => ({
      value: String(line.lineId),
      label: lineLabel(line),
      selected: line.lineId === state.selectedLineId,
    })),
    recipients: state.preview.customers.map((customer) => ({
      value: customer.customerId,
      label: customerLabel(customer),
      selected: customer.customerId === schedule?.customerId,
    })),
    product: selected?.productName ?? "",
    unresolved: selected?.unresolved ?? "",
    start: schedule?.firstServiceDate ?? "",
    allowance: String(schedule?.deliveryAllowance ?? ""),
    skips: schedule?.skippedDates.join("\n") ?? "",
    selected: selected !== undefined,
    multipleUnits: selected !== undefined && selected.quantity !== 1,
  };
}

export function projectDemandTables(preview: ServicePreview) {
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
    unresolved: preview.lines.flatMap((line) =>
      line.unresolved === null
        ? []
        : [{ cells: [lineLabel(line), line.productName, line.unresolved], warning: false }],
    ),
  };
}
