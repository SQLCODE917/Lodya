import { LOAD_SETTINGS_CONTRACT, RUNTIME_STATUS_CONTRACT } from "@lodya/core";

import { createFetchExecutor } from "../adapters/http/fetch-executor.js";
import { createPlanningCalendar } from "../adapters/browser/planning-calendar.js";
import { createWorkflowRegistry } from "../adapters/browser/workflow-registry.js";
import { mountApprovedSoup } from "../features/approved-soup/browser.js";
import { mountApplicationNavigation } from "../features/application-navigation/browser.js";
import { mountCustomerDays } from "../features/customer-days/browser.js";
import { mountCustomerMenus } from "../features/customer-menus/browser.js";
import { mountEditableSettings } from "../features/editable-settings/browser.js";
import { mountFreeTastings } from "../features/free-tastings/browser.js";
import { mountHealthyMeals } from "../features/healthy-meals/browser.js";
import { mountMenuAssignments } from "../features/menu-assignments/browser.js";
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
  "customer-days": ["week", "menu-assignments", "customer-menus", "service-scheduling"],
  "menu-assignments": ["customer-menus", "production-list"],
  settings: ["healthy-meals"],
  planning: ["healthy-meals", "free-tastings"],
  startup: ["orders", "week"],
  schedule: ["week"],
  week: ["service-scheduling", "customer-days", "menu-assignments", "customer-menus"],
  remote: ["week", "service-scheduling", "customer-days", "menu-assignments", "customer-menus"],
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
    if (["orders", "recipes", "customer-days"].includes(source)) invalidateSoup();
    workflows.accepted(source);
  },
  changed: workflows.changed,
});
const orders = mountOrderLedger(document, execute, hooks("orders").accepted);
workflows.register("orders", orders);
workflows.accepted("startup");
void orders.sync();
mountApplicationNavigation(document, window, workflows.select);
void mountRuntimeStatus(document, () => execute(RUNTIME_STATUS_CONTRACT, undefined));
void mountRecipeCatalog(document, execute, hooks("recipes")).then((handle) =>
  workflows.register("recipes", handle),
);
const initialSettings = execute(LOAD_SETTINGS_CONTRACT, undefined);
void mountEditableSettings(document, execute, initialSettings, hooks("settings")).then((handle) =>
  workflows.register("settings", handle),
);
void mountCustomerDays(document, execute, hooks("customer-days")).then((handle) =>
  workflows.register("customer-days", handle),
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
  const snapshot = await initialSettings.catch(() => null);
  const calendar = createPlanningCalendar(
    snapshot?.state === "available"
      ? snapshot.settings.planningDateFrom
      : new Intl.DateTimeFormat("sv-SE").format(new Date()),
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
