import type { RuntimeStatusState } from "./controller.js";

export type RuntimeStatusViewModel = Readonly<{
  text: string;
  state: RuntimeStatusState["phase"];
}>;

export function projectRuntimeStatus(state: RuntimeStatusState): RuntimeStatusViewModel {
  if (state.phase === "checking") return { text: "Checking…", state: "checking" };
  if (state.phase === "unavailable" || state.status === null) {
    return { text: "Unavailable", state: "unavailable" };
  }
  return {
    text: `${state.status.status}; ${state.status.store}; ${state.status.dataState}`,
    state: "ready",
  };
}
