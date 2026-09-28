import type { CustomerMenusSnapshot, PlanningDay } from "@lodya/core";

export type CustomerMenusState = Readonly<{
  snapshot: CustomerMenusSnapshot | null;
  selectedDay: PlanningDay;
  phase: "loading" | "ready" | "failed";
}>;

export type CustomerMenusAction =
  | Readonly<{ type: "loaded"; snapshot: CustomerMenusSnapshot }>
  | Readonly<{ type: "daySelected"; day: PlanningDay }>
  | Readonly<{ type: "failed" }>;

export const INITIAL_CUSTOMER_MENUS_STATE: CustomerMenusState = Object.freeze({
  snapshot: null,
  selectedDay: "monday",
  phase: "loading",
});

export function reduceCustomerMenus(
  state: CustomerMenusState,
  action: CustomerMenusAction,
): CustomerMenusState {
  if (action.type === "loaded") return { ...state, snapshot: action.snapshot, phase: "ready" };
  if (action.type === "daySelected") return { ...state, selectedDay: action.day };
  return { ...state, phase: "failed" };
}
