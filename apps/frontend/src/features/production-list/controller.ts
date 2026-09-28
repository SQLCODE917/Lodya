import type { PlanningDay, ProductionListSnapshot } from "@lodya/core";

export type ProductionListState = Readonly<{
  snapshot: ProductionListSnapshot | null;
  selectedDay: PlanningDay;
  phase: "loading" | "ready" | "failed";
}>;

export type ProductionListAction =
  | Readonly<{ type: "loaded"; snapshot: ProductionListSnapshot }>
  | Readonly<{ type: "daySelected"; day: PlanningDay }>
  | Readonly<{ type: "failed" }>;

export const INITIAL_PRODUCTION_LIST_STATE: ProductionListState = Object.freeze({
  snapshot: null,
  selectedDay: "monday",
  phase: "loading",
});

export function reduceProductionList(
  state: ProductionListState,
  action: ProductionListAction,
): ProductionListState {
  if (action.type === "loaded") return { ...state, snapshot: action.snapshot, phase: "ready" };
  if (action.type === "daySelected") return { ...state, selectedDay: action.day };
  return { ...state, phase: "failed" };
}
