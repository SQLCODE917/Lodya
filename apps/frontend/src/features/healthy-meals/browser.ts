import { HEALTHY_MEALS_CONTRACT } from "@lodya/core";

import type { NetworkExecutor } from "../../adapters/http/fetch-executor.js";
import { reduceHealthyMeals, startHealthyMeals, type HealthyMealsAction } from "./controller.js";
import { renderHealthyMeals } from "./view.js";
import { projectHealthyMeals } from "./view-model.js";

/* v8 ignore start -- Playwright covers the browser adapter. */
export async function mountHealthyMeals(root: ParentNode, execute: NetworkExecutor): Promise<void> {
  const container = root.querySelector<HTMLElement>("#healthy-meals-view");
  if (container === null) return;
  let state = startHealthyMeals().state;
  const render = () => {
    container.innerHTML = renderHealthyMeals(projectHealthyMeals(state));
    container.setAttribute("aria-busy", state.phase === "loading" ? "true" : "false");
  };
  const dispatch = (action: HealthyMealsAction) => {
    state = reduceHealthyMeals(state, action);
    render();
  };
  render();
  try {
    dispatch({ type: "loaded", rows: await execute(HEALTHY_MEALS_CONTRACT, undefined) });
  } catch {
    dispatch({ type: "failed" });
  }
}
/* v8 ignore stop */
