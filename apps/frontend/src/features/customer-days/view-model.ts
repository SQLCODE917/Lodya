import { PLANNING_DAYS, type PlanningDay } from "@lodya/core";

import type { CustomerDaysState } from "./controller.js";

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
  phase: CustomerDaysState["phase"];
  message: string;
  headings: readonly string[];
  rows: readonly Readonly<{
    customerId: string;
    displayName: string;
    days: readonly Readonly<{ day: string; label: string; value: string }>[];
  }>[];
}>;

export function projectCustomerDays(state: CustomerDaysState): CustomerDaysViewModel {
  return {
    phase: state.phase,
    message: state.message ?? "",
    headings: ["Customer", ...PLANNING_DAYS.map((day) => LABELS[day]), "Action"],
    rows: state.customers.map((customer) => ({
      customerId: customer.customerId,
      displayName: customer.displayName,
      days: PLANNING_DAYS.map((day) => ({
        day,
        label: LABELS[day],
        value: customer.days[day] === null ? "" : String(customer.days[day]),
      })),
    })),
  };
}
