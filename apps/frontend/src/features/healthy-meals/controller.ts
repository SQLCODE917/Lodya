import type { HealthyMealRow } from "@lodya/core";

export type HealthyMealsState = Readonly<{
  rows: readonly HealthyMealRow[];
  phase: "catalog-required" | "loading" | "ready" | "failed";
}>;

export type HealthyMealsAction =
  | Readonly<{ type: "loaded"; rows: readonly HealthyMealRow[] }>
  | Readonly<{ type: "failed" | "catalog-required" }>;

export const INITIAL_HEALTHY_MEALS_STATE: HealthyMealsState = Object.freeze({
  rows: [],
  phase: "loading",
});

export function reduceHealthyMeals(
  state: HealthyMealsState,
  action: HealthyMealsAction,
): HealthyMealsState {
  return action.type === "loaded"
    ? { rows: action.rows, phase: "ready" }
    : { ...state, phase: action.type };
}
