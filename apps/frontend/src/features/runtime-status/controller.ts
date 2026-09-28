import type { RuntimeStatus } from "@lodya/core";

export type RuntimeStatusState = Readonly<{
  phase: "checking" | "ready" | "unavailable";
  status: RuntimeStatus | null;
}>;

export type RuntimeStatusAction =
  | Readonly<{ type: "loaded"; status: RuntimeStatus }>
  | Readonly<{ type: "failed" }>;

export const INITIAL_RUNTIME_STATUS_STATE: RuntimeStatusState = Object.freeze({
  phase: "checking",
  status: null,
});

export function reduceRuntimeStatus(
  state: RuntimeStatusState,
  action: RuntimeStatusAction,
): RuntimeStatusState {
  return action.type === "loaded"
    ? { phase: "ready", status: action.status }
    : { ...state, phase: "unavailable", status: null };
}
