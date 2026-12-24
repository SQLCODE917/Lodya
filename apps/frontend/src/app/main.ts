import { PLANNING_WEEK_CONTRACT, planMenu } from "@lodya/core";

import { mountButtonTooltips } from "../adapters/browser/button.js";
import { createFetchExecutor } from "../adapters/http/fetch-executor.js";
import { createPlanningCalendar } from "../adapters/browser/planning-calendar.js";
import { createWorkflowRegistry } from "../adapters/browser/workflow-registry.js";
import { mountApplicationNavigation } from "../features/application-navigation/browser.js";
import { mountFreeTastings } from "../features/free-tastings/browser.js";
import { mountHealthyMeals } from "../features/healthy-meals/browser.js";
import { mountSquarespaceSync } from "../features/squarespace-sync/browser.js";
import { mountOrderLedger } from "../features/order-ledger/browser.js";
import { mountRecipeCatalog } from "../features/recipe-catalog/browser.js";
import { mountWeeklySchedule } from "../features/weekly-schedule/browser.js";
import { weekHeading } from "../shared/presentation/calendar.js";
import styles from "./app.module.css";

const applicationClass = styles.application;
if (applicationClass === undefined) throw new Error("Frontend styles did not build.");
document.documentElement.classList.add(applicationClass);
mountButtonTooltips(document);

const execute = createFetchExecutor(globalThis.fetch.bind(globalThis), (error) => {
  console.error(error);
});
const workflows = createWorkflowRegistry({
  catalog: ["healthy-meals"],
  ledgerQuery: ["orders"],
  planning: ["healthy-meals", "free-tastings"],
  startup: ["orders", "week", "healthy-meals", "free-tastings"],
  remote: ["week"],
  orders: ["week", "orders", "healthy-meals", "free-tastings"],
});
const planResult = document.querySelector<HTMLElement>("[data-plan-result]");
if (!planResult) throw new Error("Missing menu draft result.");
const emptyDraft = planResult.textContent;
const resetDraft = () => {
  planResult.textContent = emptyDraft;
};
const scheduleChanges =
  typeof BroadcastChannel === "function"
    ? new BroadcastChannel("lodya:service-schedule-changes")
    : null;
scheduleChanges?.addEventListener("message", () => {
  resetDraft();
  workflows.accepted("remote");
});
const onLedgerRead = mountSquarespaceSync(document, execute, (source) => {
  if (source === "orders") resetDraft();
  workflows.accepted(source);
});
workflows.register(
  "orders",
  mountOrderLedger(document, execute, onLedgerRead, () => workflows.accepted("ledgerQuery")),
);
workflows.accepted("startup");
mountApplicationNavigation(document, window, workflows.select);

void mountRecipeCatalog(document, execute, {
  accepted: resetDraft,
  changed: workflows.changed,
}).then((handle) => workflows.register("recipes", handle));
const mountPlanning = async () => {
  const monday = await execute(PLANNING_WEEK_CONTRACT, undefined).catch(() => null);
  const calendar = createPlanningCalendar(
    monday ?? new Intl.DateTimeFormat("sv-SE").format(new Date()),
  );
  const showPlanningWeek = () => {
    for (const label of document.querySelectorAll("[data-planning-week]")) {
      label.textContent = weekHeading(calendar.active.from, calendar.active.through);
    }
  };
  showPlanningWeek();
  calendar.onChange(() => {
    resetDraft();
    showPlanningWeek();
    workflows.accepted("planning");
  });
  workflows.register(
    "week",
    mountWeeklySchedule(
      document,
      execute,
      () => {
        resetDraft();
        scheduleChanges?.postMessage(null);
      },
      workflows.changed,
      calendar,
      (week, demand) => {
        const outcome = planMenu(week, demand);
        planResult.textContent = `Menu planning is ${outcome}. No draft was created.`;
        window.location.hash = "customer-menus";
      },
    ),
  );
  workflows.register("healthy-meals", mountHealthyMeals(document, execute, calendar));
  workflows.register("free-tastings", mountFreeTastings(document, execute, calendar));
};
void mountPlanning();
