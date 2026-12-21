import type { HealthyMealRow } from "@lodya/core";

export type HealthyMealsState = Readonly<{
  rows: readonly HealthyMealRow[];
  phase: "catalog-required" | "loading" | "ready" | "failed";
}>;

export type HealthyMealsAction =
  | Readonly<{ type: "loaded"; rows: readonly HealthyMealRow[] }>
  | Readonly<{ type: "failed" | "catalog-required" }>;

export type HealthyMealsEffect = Readonly<{ type: "load" }>;

export const INITIAL_HEALTHY_MEALS_STATE: HealthyMealsState = Object.freeze({
  rows: [],
  phase: "loading",
});

export function startHealthyMeals(): Readonly<{
  state: HealthyMealsState;
  effects: readonly HealthyMealsEffect[];
}> {
  return { state: INITIAL_HEALTHY_MEALS_STATE, effects: [{ type: "load" }] };
}

export function reduceHealthyMeals(
  state: HealthyMealsState,
  action: HealthyMealsAction,
): HealthyMealsState {
  return action.type === "loaded"
    ? { rows: action.rows, phase: "ready" }
    : { ...state, phase: action.type };
}
