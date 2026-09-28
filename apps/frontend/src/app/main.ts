import { RUNTIME_STATUS_CONTRACT } from "@lodya/core";

import { createFetchExecutor } from "../adapters/http/fetch-executor.js";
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
import styles from "./app.module.css";

const applicationClass = styles.application;
if (applicationClass === undefined) throw new Error("Frontend styles did not build.");
document.documentElement.classList.add(applicationClass);

const execute = createFetchExecutor(globalThis.fetch.bind(globalThis), (error) => {
  console.error(error);
});
mountApplicationNavigation(document, window);
void mountRuntimeStatus(document, () => execute(RUNTIME_STATUS_CONTRACT, undefined));
void mountRecipeCatalog(document, execute);
void mountEditableSettings(document, execute);
void mountOrderLedger(document, execute);
void mountCustomerDays(document, execute);
void mountMenuAssignments(document, execute);
void mountCustomerMenus(document, execute);
void mountProductionList(document, execute);
void mountHealthyMeals(document, execute);
void mountFreeTastings(document, execute);
