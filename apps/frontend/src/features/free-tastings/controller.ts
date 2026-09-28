import type { FreeTastingRow } from "@lodya/core";

export type FreeTastingsState = Readonly<{
  rows: readonly FreeTastingRow[];
  phase: "loading" | "ready" | "failed";
}>;

export type FreeTastingsAction =
  | Readonly<{ type: "loaded"; rows: readonly FreeTastingRow[] }>
  | Readonly<{ type: "failed" }>;

export type FreeTastingsEffect = Readonly<{ type: "load" }>;

export const INITIAL_FREE_TASTINGS_STATE: FreeTastingsState = Object.freeze({
  rows: [],
  phase: "loading",
});

export function startFreeTastings(): Readonly<{
  state: FreeTastingsState;
  effects: readonly FreeTastingsEffect[];
}> {
  return { state: INITIAL_FREE_TASTINGS_STATE, effects: [{ type: "load" }] };
}

export function reduceFreeTastings(
  state: FreeTastingsState,
  action: FreeTastingsAction,
): FreeTastingsState {
  return action.type === "loaded"
    ? { rows: action.rows, phase: "ready" }
    : { ...state, phase: "failed" };
}
