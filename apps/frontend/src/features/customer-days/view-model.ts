import { PLANNING_DAYS, type Customer, type PlanningDay } from "@lodya/core";
import { recordStatus, type RecordEdit } from "../../shared/editing/record-state.js";
import type { EditableCell } from "../../shared/presentation/editable-cell.js";
const LABELS: Record<PlanningDay, string> = {
  monday: "Monday",
  tuesday: "Tuesday",
  wednesday: "Wednesday",
  thursday: "Thursday",
  friday: "Friday",
  saturday: "Saturday",
  sunday: "Sunday",
  nextMonday: "Next Monday",
};
export type CustomerDaysViewModel = Readonly<{
  phase: "loading" | "ready" | "failed";
  headings: readonly string[];
  rows: readonly Readonly<{ recordKey: string; cells: readonly EditableCell[] }>[];
}>;
export function projectCustomerDays(
  states: readonly RecordEdit<Customer>[],
  phase: CustomerDaysViewModel["phase"] = "ready",
): CustomerDaysViewModel {
  return {
    phase,
    headings: ["Customer", ...PLANNING_DAYS.map((day) => LABELS[day])],
    rows: states.map((state) => {
      const customer = state.record;
      return {
        recordKey: customer.customerId,
        cells: [
          {
            recordKey: customer.customerId,
            key: "displayName",
            label: `Customer name for ${customer.displayName}`,
            value: customer.displayName,
            required: true,
            status: recordStatus(state),
          },
          ...PLANNING_DAYS.map(
            (day): EditableCell => ({
              recordKey: customer.customerId,
              key: day,
              label: `${LABELS[day]} for ${customer.displayName}`,
              value: customer.days[day] === null ? "" : String(customer.days[day]),
              kind: "integer",
              status: recordStatus(state),
            }),
          ),
        ],
      };
    }),
  };
}
