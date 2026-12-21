import { PLANNING_WEEK_CONTRACT, RUNTIME_STATUS_CONTRACT } from "@lodya/core";

import { createFetchExecutor } from "../adapters/http/fetch-executor.js";
import { createPlanningCalendar } from "../adapters/browser/planning-calendar.js";
import { createWorkflowRegistry } from "../adapters/browser/workflow-registry.js";
import { mountApprovedSoup } from "../features/approved-soup/browser.js";
import { mountApplicationNavigation } from "../features/application-navigation/browser.js";
import { mountCustomerMenus } from "../features/customer-menus/browser.js";
import { mountFreeTastings } from "../features/free-tastings/browser.js";
import { mountHealthyMeals } from "../features/healthy-meals/browser.js";
import { mountMenuAssignments } from "../features/menu-assignments/browser.js";
import { mountSquarespaceSync } from "../features/squarespace-sync/browser.js";
import { mountOrderLedger } from "../features/order-ledger/browser.js";
import { mountProductionList } from "../features/production-list/browser.js";
import { mountRecipeCatalog } from "../features/recipe-catalog/browser.js";
import { mountRuntimeStatus } from "../features/runtime-status/browser.js";
import { mountServiceScheduling } from "../features/service-scheduling/browser.js";
import { mountSoupMenuPreview } from "../features/soup-menu-preview/browser.js";
import { mountWeeklySchedule } from "../features/weekly-schedule/browser.js";
import { weekHeading } from "../shared/presentation/calendar.js";
import styles from "./app.module.css";

const applicationClass = styles.application;
if (applicationClass === undefined) throw new Error("Frontend styles did not build.");
document.documentElement.classList.add(applicationClass);

const execute = createFetchExecutor(globalThis.fetch.bind(globalThis), (error) => {
  console.error(error);
});
const workflows = createWorkflowRegistry({
  recipes: ["menu-assignments", "production-list"],
  "menu-assignments": ["customer-menus", "production-list"],
  catalog: ["healthy-meals"],
  planning: ["healthy-meals", "free-tastings"],
  startup: ["orders", "week"],
  schedule: ["week"],
  week: ["service-scheduling", "menu-assignments", "customer-menus"],
  remote: ["week", "service-scheduling", "menu-assignments", "customer-menus"],
  orders: ["week", "orders", "healthy-meals", "free-tastings", "service-scheduling"],
});
let invalidateSoup: ReturnType<typeof mountSoupMenuPreview> = () => {};
const scheduleChanges =
  typeof BroadcastChannel === "function"
    ? new BroadcastChannel("lodya:service-schedule-changes")
    : null;
scheduleChanges?.addEventListener("message", () => {
  invalidateSoup("remote-schedule");
  workflows.accepted("remote");
});
const hooks = (source: string) => ({
  accepted: () => {
    if (["orders", "recipes"].includes(source)) invalidateSoup();
    workflows.accepted(source);
  },
  changed: workflows.changed,
});
const onLedgerRead = mountSquarespaceSync(document, execute, (source) => hooks(source).accepted());
workflows.register("orders", mountOrderLedger(document, execute, onLedgerRead));
workflows.accepted("startup");
mountApplicationNavigation(document, window, workflows.select);
void mountRuntimeStatus(document, () => execute(RUNTIME_STATUS_CONTRACT, undefined));
void mountRecipeCatalog(document, execute, hooks("recipes")).then((handle) =>
  workflows.register("recipes", handle),
);
void mountMenuAssignments(document, execute, hooks("menu-assignments")).then((handle) =>
  workflows.register("menu-assignments", handle),
);
void mountCustomerMenus(document, execute).then((handle) =>
  workflows.register("customer-menus", handle),
);
void mountProductionList(document, execute).then((handle) =>
  workflows.register("production-list", handle),
);
async function mountPlanning() {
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
    showPlanningWeek();
    workflows.accepted("planning");
  });
  const refreshApprovedSoup = mountApprovedSoup(document, execute, calendar);
  invalidateSoup = mountSoupMenuPreview(document, execute, refreshApprovedSoup, calendar);
  workflows.register(
    "week",
    mountWeeklySchedule(
      document,
      execute,
      () => {
        invalidateSoup();
        scheduleChanges?.postMessage(null);
        workflows.accepted("week");
      },
      workflows.changed,
      calendar,
    ),
  );
  void mountHealthyMeals(document, execute, calendar).then((handle) =>
    workflows.register("healthy-meals", handle),
  );
  void mountFreeTastings(document, execute, calendar).then((handle) =>
    workflows.register("free-tastings", handle),
  );
  void mountServiceScheduling(document, execute, calendar, (revisionChanged) => {
    invalidateSoup();
    if (revisionChanged) {
      scheduleChanges?.postMessage(null);
      workflows.accepted("schedule");
    }
  }).then((handle) => workflows.register("service-scheduling", handle));
}
void mountPlanning();
