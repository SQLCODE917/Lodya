import type { PlanningCalendar } from "../../adapters/browser/planning-calendar.js";
import { HEALTHY_MEALS_CONTRACT } from "@lodya/core";

import type { NetworkExecutor } from "../../adapters/http/fetch-executor.js";
import { reduceHealthyMeals, startHealthyMeals, type HealthyMealsAction } from "./controller.js";
import { renderHealthyMeals } from "./view.js";
import { projectHealthyMeals } from "./view-model.js";

/* v8 ignore start -- Playwright covers the browser adapter. */
export async function mountHealthyMeals(
  root: ParentNode,
  execute: NetworkExecutor,
  calendar: PlanningCalendar,
): Promise<{ refresh(): Promise<boolean> } | null> {
  const container = root.querySelector<HTMLElement>("#healthy-meals-view");
  if (container === null) return null;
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
  calendar.onChange(() => {
    state = startHealthyMeals().state;
    render();
  });
  let refreshing = false;
  const refresh = async (): Promise<boolean> => {
    if (refreshing) return false;
    refreshing = true;
    const week = calendar.active;
    try {
      const rows = await execute(HEALTHY_MEALS_CONTRACT, week.from);
      if (week === calendar.active)
        dispatch("state" in rows ? { type: rows.state } : { type: "loaded", rows });
      return true;
    } catch {
      if (week !== calendar.active) return true;
      dispatch({ type: "failed" });
      return false;
    } finally {
      refreshing = false;
    }
  };
  await refresh();
  return { refresh };
}
/* v8 ignore stop */
