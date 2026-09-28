import type { FreeTastingRow } from "@lodya/core";

import type { FreeTastingsState } from "./controller.js";

export type FreeTastingsViewModel = Readonly<{
  phase: FreeTastingsState["phase"];
  rows: readonly Readonly<{
    firstName: string;
    lastName: string;
    recurringDeliveryAddress: string;
    phone: string;
    orderNumber: string;
    freeTastingDeliveryDate: string;
    lineItemQuantity: string;
    lineItemProductName: string;
    freeTastingDueDate: string;
  }>[];
}>;

function display(value: string | null): string {
  return value ?? "";
}

function projectRow(row: FreeTastingRow): FreeTastingsViewModel["rows"][number] {
  return {
    firstName: row.firstName,
    lastName: row.lastName,
    recurringDeliveryAddress: display(row.recurringDeliveryAddress),
    phone: row.phone,
    orderNumber: row.orderNumber,
    freeTastingDeliveryDate: row.freeTastingDeliveryDate,
    lineItemQuantity: String(row.lineItemQuantity),
    lineItemProductName: row.lineItemProductName,
    freeTastingDueDate: display(row.freeTastingDueDate),
  };
}

export function projectFreeTastings(state: FreeTastingsState): FreeTastingsViewModel {
  return { phase: state.phase, rows: state.rows.map(projectRow) };
}
