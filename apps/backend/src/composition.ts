import type { RequestListener } from "node:http";

import {
  serviceWeek,
  approveSoupMenu,
  listApprovedSoup,
  type OrderFetchReport,
  type PackageRule,
} from "@lodya/core";
import { fetchOrders, type SquarespaceOptions } from "./orders/squarespace.js";
import { SqliteOrderIntake } from "./sqlite/order-intake.js";
import { createApiHandler } from "./api-handler.js";
import { openDatabase } from "./sqlite/open-database.js";
import { SqliteEditableSettings } from "./sqlite/editable-settings.js";
import { SqliteApprovedSoup } from "./sqlite/approved-soup.js";
import { SqliteScheduleReads } from "./sqlite/schedule-reads.js";
import { SqliteServiceSchedules } from "./sqlite/service-schedules.js";
import { SqliteCustomerDays } from "./sqlite/customer-days.js";
import { SqliteOrderLedger } from "./sqlite/order-ledger.js";
import { SqliteMenuPositions } from "./sqlite/menu-assignments.js";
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
  soupApprovalEnabled = false,
  tasting = tastingConfiguration({}),
  today = kitchenDate(squarespace.timeZone),
): Promise<LodyaApplication> {
  const database = await openDatabase(databasePath);
  const writes = new WriteQueue(logger);
  const recipeCatalog = new SqliteRecipeCatalog(database);
  const currentWeek = () => serviceWeek(today());
  const editableSettings = new SqliteEditableSettings(database, currentWeek, tasting);
  const orderLedger = new SqliteOrderLedger(database);
  const customerDays = new SqliteCustomerDays(database);
  const menuPositions = new SqliteMenuPositions(database);
  const runtimeState = new SqliteRuntimeState(database);
  const scheduleReads = new SqliteScheduleReads(database, packageRules);
  const approvedSoup = new SqliteApprovedSoup(database);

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
      editableSettings,
      orderLedger,
      customerDays,
      menuPositions,
      runtimeState,
      fetchPurchases,
      new SqliteServiceSchedules(database),
      scheduleReads,
      {
        enabled: soupApprovalEnabled,
        approve: (command) =>
          approvedSoup.transaction(() =>
            approveSoupMenu(
              command,
              soupApprovalEnabled,
              customerDays,
              scheduleReads,
              recipeCatalog,
              approvedSoup,
              currentWeek().from,
            ),
          ),
        list: (date) => listApprovedSoup(date, approvedSoup),
      },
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
