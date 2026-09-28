import { FREE_TASTINGS_CONTRACT } from "@lodya/core";

import type { NetworkExecutor } from "../../adapters/http/fetch-executor.js";
import { reduceFreeTastings, startFreeTastings, type FreeTastingsAction } from "./controller.js";
import { renderFreeTastings } from "./view.js";
import { projectFreeTastings } from "./view-model.js";

/* v8 ignore start -- Playwright covers the browser adapter. */
export async function mountFreeTastings(root: ParentNode, execute: NetworkExecutor): Promise<void> {
  const container = root.querySelector<HTMLElement>("#free-tastings-view");
  if (container === null) return;
  let state = startFreeTastings().state;
  const render = () => {
    container.innerHTML = renderFreeTastings(projectFreeTastings(state));
    container.setAttribute("aria-busy", state.phase === "loading" ? "true" : "false");
  };
  const dispatch = (action: FreeTastingsAction) => {
    state = reduceFreeTastings(state, action);
    render();
  };
  render();
  try {
    dispatch({ type: "loaded", rows: await execute(FREE_TASTINGS_CONTRACT, undefined) });
  } catch {
    dispatch({ type: "failed" });
  }
}
/* v8 ignore stop */
