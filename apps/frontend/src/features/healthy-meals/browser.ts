import { mountPlanningReport } from "../../adapters/browser/planning-report.js";
import type { PlanningCalendar } from "../../adapters/browser/planning-calendar.js";
import { HEALTHY_MEALS_CONTRACT } from "@lodya/core";

import type { NetworkExecutor } from "../../adapters/http/fetch-executor.js";
import { reduceHealthyMeals, INITIAL_HEALTHY_MEALS_STATE } from "./controller.js";
import { renderHealthyMeals } from "./view.js";
import { projectHealthyMeals } from "./view-model.js";

/* v8 ignore start -- Playwright covers the browser adapter. */
export function mountHealthyMeals(
  root: ParentNode,
  execute: NetworkExecutor,
  calendar: PlanningCalendar,
) {
  return mountPlanningReport(root.querySelector<HTMLElement>("#healthy-meals-view"), calendar, {
    initial: INITIAL_HEALTHY_MEALS_STATE,
    read: (monday) => execute(HEALTHY_MEALS_CONTRACT, monday),
    loaded: (state, rows) =>
      reduceHealthyMeals(state, "state" in rows ? { type: rows.state } : { type: "loaded", rows }),
    failed: (state) => reduceHealthyMeals(state, { type: "failed" }),
    render: (state) => renderHealthyMeals(projectHealthyMeals(state)),
  });
}
/* v8 ignore stop */
