import type { FreeTastingRow } from "@lodya/core";

export type FreeTastingsState = Readonly<{
  rows: readonly FreeTastingRow[];
  phase: "loading" | "ready" | "failed";
}>;

export type FreeTastingsAction =
  | Readonly<{ type: "loaded"; rows: readonly FreeTastingRow[] }>
  | Readonly<{ type: "failed" }>;

export const INITIAL_FREE_TASTINGS_STATE: FreeTastingsState = Object.freeze({
  rows: [],
  phase: "loading",
});

export function reduceFreeTastings(
  state: FreeTastingsState,
  action: FreeTastingsAction,
): FreeTastingsState {
  return action.type === "loaded"
    ? { rows: action.rows, phase: "ready" }
    : { ...state, phase: "failed" };
}
