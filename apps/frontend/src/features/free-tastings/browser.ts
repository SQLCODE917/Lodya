import { mountPlanningReport } from "../../adapters/browser/planning-report.js";
import type { PlanningCalendar } from "../../adapters/browser/planning-calendar.js";
import { FREE_TASTINGS_CONTRACT } from "@lodya/core";

import type { NetworkExecutor } from "../../adapters/http/fetch-executor.js";
import { reduceFreeTastings, INITIAL_FREE_TASTINGS_STATE } from "./controller.js";
import { renderFreeTastings } from "./view.js";
import { projectFreeTastings } from "./view-model.js";

/* v8 ignore start -- Playwright covers the browser adapter. */
export function mountFreeTastings(
  root: ParentNode,
  execute: NetworkExecutor,
  calendar: PlanningCalendar,
) {
  return mountPlanningReport(root.querySelector<HTMLElement>("#free-tastings-view"), calendar, {
    initial: INITIAL_FREE_TASTINGS_STATE,
    read: (monday) => execute(FREE_TASTINGS_CONTRACT, monday),
    loaded: (state, rows) => reduceFreeTastings(state, { type: "loaded", rows }),
    failed: (state) => reduceFreeTastings(state, { type: "failed" }),
    render: (state) => renderFreeTastings(projectFreeTastings(state)),
  });
}
/* v8 ignore stop */
