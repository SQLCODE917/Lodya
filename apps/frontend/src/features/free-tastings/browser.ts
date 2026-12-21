import type { PlanningCalendar } from "../../adapters/browser/planning-calendar.js";
import { FREE_TASTINGS_CONTRACT } from "@lodya/core";

import type { NetworkExecutor } from "../../adapters/http/fetch-executor.js";
import { reduceFreeTastings, startFreeTastings, type FreeTastingsAction } from "./controller.js";
import { renderFreeTastings } from "./view.js";
import { projectFreeTastings } from "./view-model.js";

/* v8 ignore start -- Playwright covers the browser adapter. */
export async function mountFreeTastings(
  root: ParentNode,
  execute: NetworkExecutor,
  calendar: PlanningCalendar,
): Promise<{ refresh(): Promise<boolean> } | null> {
  const container = root.querySelector<HTMLElement>("#free-tastings-view");
  if (container === null) return null;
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
  calendar.onChange(() => {
    state = startFreeTastings().state;
    render();
  });
  let refreshing = false;
  const refresh = async (): Promise<boolean> => {
    if (refreshing) return false;
    refreshing = true;
    const week = calendar.active;
    try {
      const rows = await execute(FREE_TASTINGS_CONTRACT, week.from);
      if (week === calendar.active) dispatch({ type: "loaded", rows });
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
