import { RUNTIME_STATUS_CONTRACT } from "@lodya/core";

import styles from "./app.module.css";
import { mountCustomerDays } from "./customer-days-ui.js";
import { mountCustomerMenus } from "./customer-menus-ui.js";
import { mountEditableSettings } from "./editable-settings-ui.js";
import { mountFreeTastings } from "./free-tastings-ui.js";
import { mountHealthyMeals } from "./healthy-meals-ui.js";
import { createFetchExecutor } from "./network.js";
import { mountMenuAssignments } from "./menu-assignments-ui.js";
import { mountOrderLedger } from "./order-ledger-ui.js";
import { mountProductionList } from "./production-list-ui.js";
import { mountRecipeCatalog } from "./recipe-catalog-ui.js";
import { mountRuntimeStatus } from "./runtime-status-ui.js";

const applicationClass = styles.application;
if (applicationClass === undefined) throw new Error("Frontend styles did not build.");
document.documentElement.classList.add(applicationClass);

const execute = createFetchExecutor(globalThis.fetch.bind(globalThis), (error) => {
  console.error(error);
});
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
