import type { RequestListener } from "node:http";

import {
  serviceWeek,
  type OrderFetchReport,
  type CatalogSyncReport,
  type PlanningFiltersPort,
  type PackageRule,
} from "@lodya/core";
import { fetchOrders, type SquarespaceOptions } from "./orders/squarespace.js";
import { SqliteOrderIntake } from "./sqlite/order-intake.js";
import { createApiHandler } from "./api-handler.js";
import { openDatabase } from "./sqlite/open-database.js";
import { SqliteCatalog } from "./sqlite/catalog.js";
import { syncCatalog } from "./orders/catalog.js";
import { SqliteScheduleReads } from "./sqlite/schedule-reads.js";
import { SqliteServiceSchedules } from "./sqlite/service-schedules.js";
import { SqliteCustomerDays } from "./sqlite/customer-days.js";
import { SqliteOrderLedger } from "./sqlite/order-ledger.js";
import { SqliteRecipeCatalog } from "./sqlite/recipe-catalog.js";
import { SqliteRuntimeState } from "./sqlite/runtime-state.js";
import { SILENT_RUNTIME_LOGGER, type RuntimeLogger } from "./runtime-logger.js";
import { tastingConfiguration, kitchenDate } from "./runtime-config.js";
import { WriteQueue } from "./write-queue.js";

export type LodyaApplication = Readonly<{
  apiHandler: RequestListener;
  close(): Promise<void>;
}>;

export async function openLodyaApplication(
  databasePath: string,
  logger: RuntimeLogger = SILENT_RUNTIME_LOGGER,
  squarespace: SquarespaceOptions = { apiKey: "" },
  packageRules?: ReadonlyMap<string, PackageRule>,
  tasting = tastingConfiguration({}),
  today = kitchenDate(squarespace.timeZone),
): Promise<LodyaApplication> {
  const database = await openDatabase(databasePath, squarespace.timeZone);
  const writes = new WriteQueue(logger);
  const recipeCatalog = new SqliteRecipeCatalog(database);
  const currentWeek = () => serviceWeek(today());
  const catalog = new SqliteCatalog(database);
  const filters: PlanningFiltersPort = {
    load(report) {
      const week = currentWeek();
      const healthyMealSkus = report === "healthy-meals" ? catalog.mealSkus() : [];
      if (healthyMealSkus === null) return null;
      return {
        healthyMealSkus,
        freeTastingSkus: [tasting.freeTastingSku],
        oneDayTastingSkus: [tasting.oneDayTastingSku],
        planningDateFrom: week.from,
        planningDateTo: week.through,
      };
    },
  };
  let activeCatalog: Promise<CatalogSyncReport> | undefined;
  function refreshCatalog() {
    activeCatalog ??= syncCatalog(squarespace, {
      replace: (snapshot, skus) => writes.enqueue(() => catalog.replace(snapshot, skus)),
      hasSnapshot: () => catalog.hasSnapshot(),
    }).finally(() => {
      activeCatalog = undefined;
    });
    return activeCatalog;
  }
  const orderLedger = new SqliteOrderLedger(database);
  const customerDays = new SqliteCustomerDays(database);
  const runtimeState = new SqliteRuntimeState(database);
  const scheduleReads = new SqliteScheduleReads(database, packageRules);

  let activeFetch: Promise<OrderFetchReport> | undefined;
  function fetchPurchases() {
    activeFetch ??= fetchOrders(
      new SqliteOrderIntake(database),
      squarespace,
      "incremental",
      writes,
    ).finally(() => {
      activeFetch = undefined;
    });
    return activeFetch;
  }

  let closed = false;
  return {
    apiHandler: createApiHandler(
      recipeCatalog,
      filters,
      refreshCatalog,
      orderLedger,
      customerDays,
      runtimeState,
      fetchPurchases,
      new SqliteServiceSchedules(database),
      scheduleReads,
      logger,
      writes,
      currentWeek,
    ),
    async close() {
      if (closed) return;
      closed = true;
      await writes.close();
      database.close();
    },
  };
}
