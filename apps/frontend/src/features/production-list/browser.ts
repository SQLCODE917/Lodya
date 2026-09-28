import { PRODUCTION_LIST_CONTRACT, type PlanningDay } from "@lodya/core";

import type { NetworkExecutor } from "../../adapters/http/fetch-executor.js";
import {
  INITIAL_PRODUCTION_LIST_STATE,
  reduceProductionList,
  type ProductionListAction,
} from "./controller.js";
import { renderProductionList } from "./view.js";
import { projectProductionList } from "./view-model.js";

/* v8 ignore start -- Playwright covers the browser adapter. */
export async function mountProductionList(
  root: ParentNode,
  execute: NetworkExecutor,
): Promise<void> {
  const container = root.querySelector<HTMLElement>("#production-list-view");
  if (container === null) return;
  let state = INITIAL_PRODUCTION_LIST_STATE;
  const render = () => {
    container.innerHTML = renderProductionList(projectProductionList(state));
    container.setAttribute("aria-busy", state.phase === "loading" ? "true" : "false");
  };
  const dispatch = (action: ProductionListAction) => {
    state = reduceProductionList(state, action);
    render();
  };
  container.addEventListener("change", (event) => {
    const select = event.target as HTMLSelectElement | null;
    if (select?.dataset.productionListDay !== undefined) {
      dispatch({ type: "daySelected", day: select.value as PlanningDay });
    }
  });
  render();
  try {
    dispatch({ type: "loaded", snapshot: await execute(PRODUCTION_LIST_CONTRACT, undefined) });
  } catch {
    dispatch({ type: "failed" });
  }
}
/* v8 ignore stop */
