import { RUNTIME_STATUS_CONTRACT } from "@lodya/core";

import { createFetchExecutor } from "../adapters/http/fetch-executor.js";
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
import styles from "./app.module.css";

const applicationClass = styles.application;
if (applicationClass === undefined) throw new Error("Frontend styles did not build.");
document.documentElement.classList.add(applicationClass);

const execute = createFetchExecutor(globalThis.fetch.bind(globalThis), (error) => {
  console.error(error);
});
const workflows = createWorkflowRegistry({
  recipes: ["menu-assignments", "production-list"],
  "customer-days": ["menu-assignments", "customer-menus", "service-scheduling"],
  "menu-assignments": ["customer-menus", "production-list"],
  settings: ["healthy-meals", "free-tastings"],
  orders: ["healthy-meals", "free-tastings", "service-scheduling"],
});
const refreshApprovedSoup = mountApprovedSoup(document, execute);
const invalidateSoup = mountSoupMenuPreview(document, execute, refreshApprovedSoup);
const scheduleChanges =
  typeof BroadcastChannel === "function"
    ? new BroadcastChannel("lodya:service-schedule-changes")
    : null;
scheduleChanges?.addEventListener("message", () => invalidateSoup("remote-schedule"));
const hooks = (source: string) => ({
  accepted: () => {
    if (["orders", "recipes", "customer-days"].includes(source)) invalidateSoup();
    workflows.accepted(source);
  },
  changed: workflows.changed,
});
mountApplicationNavigation(document, window, workflows.select);
void mountRuntimeStatus(document, () => execute(RUNTIME_STATUS_CONTRACT, undefined));
void mountRecipeCatalog(document, execute, hooks("recipes")).then((handle) =>
  workflows.register("recipes", handle),
);
void mountEditableSettings(document, execute, hooks("settings")).then((handle) =>
  workflows.register("settings", handle),
);
void mountOrderLedger(document, execute, hooks("orders").accepted);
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
void mountHealthyMeals(document, execute).then((handle) =>
  workflows.register("healthy-meals", handle),
);
void mountFreeTastings(document, execute).then((handle) =>
  workflows.register("free-tastings", handle),
);
void mountServiceScheduling(document, execute, (revisionChanged) => {
  invalidateSoup();
  if (revisionChanged) scheduleChanges?.postMessage(null);
}).then((handle) => workflows.register("service-scheduling", handle));
