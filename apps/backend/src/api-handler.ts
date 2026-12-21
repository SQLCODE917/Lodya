import type { IncomingMessage, RequestListener, ServerResponse } from "node:http";

import {
  type DemandRange,
  encodeApiFailure,
  CONFIGURATION_REQUIRED_FAILURE,
  ConfigurationRequiredError,
  CUSTOMER_MENUS_CONTRACT,
  FREE_TASTINGS_CONTRACT,
  HEALTHY_MEALS_CONTRACT,
  INVALID_REQUEST_FAILURE,
  INTERNAL_ERROR_FAILURE,
  LIST_CUSTOMERS_CONTRACT,
  LIST_MENU_POSITIONS_CONTRACT,
  LIST_RECIPES_CONTRACT,
  LOAD_SETTINGS_CONTRACT,
  ORDER_LEDGER_CONTRACT,
  FETCH_ORDERS_CONTRACT,
  SERVICE_PREVIEW_CONTRACT,
  SCHEDULE_DISCOVERY_CONTRACT,
  discoverScheduleLines,
  type ScheduleReadPort,
  SOUP_MENU_PREVIEW_CONTRACT,
  APPROVE_SOUP_CONTRACT,
  APPROVED_SOUP_CONTRACT,
  type ApproveSoupQuery,
  type ApproveSoupResult,
  type ApprovedSoupSnapshot,
  previewSoupMenu,
  SAVE_SERVICE_SCHEDULE_CONTRACT,
  previewServiceDemand,
  saveServiceSchedule,
  type ServiceSchedulePort,
  type OrderFetchPort,
  loadEditableSettings,
  listOrderLedger,
  listCustomerDays,
  deriveCustomerMenus,
  deriveFreeTastings,
  deriveHealthyMeals,
  deriveProductionList,
  listMenuPositions,
  listRecipeCatalog,
  METHOD_NOT_ALLOWED_FAILURE,
  PAYLOAD_TOO_LARGE_FAILURE,
  PRODUCTION_LIST_CONTRACT,
  ROUTE_NOT_FOUND_FAILURE,
  RUNTIME_STATUS_CONTRACT,
  UPDATE_RECIPE_CONTRACT,
  UPDATE_SETTINGS_CONTRACT,
  UPDATE_CUSTOMER_CONTRACT,
  UPDATE_MENU_POSITION_CONTRACT,
  updateEditableSettings,
  updateCustomerDays,
  updateMenuPosition,
  updateRecipeCatalog,
  STORE_UNAVAILABLE_FAILURE,
  StoreUnavailableError,
  getRuntimeStatus,
  type ContractDiagnostic,
  type CustomerDaysPort,
  type EditableSettingsPort,
  type MenuPositionPort,
  type OrderLedgerPort,
  type RecipeCatalogPort,
  type RuntimeStatePort,
  type WireRequest,
  type WireResponse,
} from "@lodya/core";

import { SILENT_RUNTIME_LOGGER, type RuntimeLogger } from "./runtime-logger.js";
import { WriteQueue } from "./write-queue.js";

const MAX_REQUEST_BYTES = 1_000_000;

class PayloadTooLargeError extends Error {}

async function toWireRequest(request: IncomingMessage): Promise<WireRequest> {
  const headers: Record<string, string> = {};
  for (const [name, value] of Object.entries(request.headers)) {
    if (typeof value === "string") headers[name] = value;
    else if (value !== undefined) headers[name] = value.join(", ");
  }
  const chunks: Buffer[] = [];
  let byteLength = 0;
  for await (const chunk of request) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk as Uint8Array);
    byteLength += buffer.byteLength;
    if (byteLength > MAX_REQUEST_BYTES) throw new PayloadTooLargeError();
    chunks.push(buffer);
  }
  return {
    method: request.method ?? "",
    path: new URL(request.url ?? "/", "http://lodya.local").pathname,
    headers,
    body: Buffer.concat(chunks).toString("utf8"),
  };
}

function sendWireResponse(
  response: ServerResponse,
  wireResponse: WireResponse,
  method: string,
): void {
  const body = Buffer.from(wireResponse.body);
  response.writeHead(wireResponse.status, {
    ...wireResponse.headers,
    "content-length": body.byteLength,
  });
  response.end(method === "HEAD" ? undefined : body);
}

function diagnosticResponse(
  diagnostic: ContractDiagnostic,
  allowedMethods: readonly string[],
): WireResponse {
  if (diagnostic.code === "METHOD_NOT_ALLOWED") {
    return encodeApiFailure(METHOD_NOT_ALLOWED_FAILURE, {
      allow: allowedMethods.join(", "),
    });
  }
  if (diagnostic.code === "ROUTE_NOT_FOUND") {
    return encodeApiFailure(ROUTE_NOT_FOUND_FAILURE);
  }
  return encodeApiFailure(INVALID_REQUEST_FAILURE);
}

export function createApiHandler(
  recipeCatalog: RecipeCatalogPort,
  editableSettings: EditableSettingsPort,
  orderLedger: OrderLedgerPort,
  customerDays: CustomerDaysPort,
  menuPositions: MenuPositionPort,
  runtimeState: RuntimeStatePort,
  fetchPurchases: OrderFetchPort,
  serviceSchedules: ServiceSchedulePort,
  scheduleReads: ScheduleReadPort,
  approvedSoup: Readonly<{
    enabled: boolean;
    approve: (command: ApproveSoupQuery) => Promise<ApproveSoupResult>;
    list: (date: string) => ApprovedSoupSnapshot;
  }>,
  logger: RuntimeLogger = SILENT_RUNTIME_LOGGER,
  writes: WriteQueue = new WriteQueue(logger),
  currentWeek: () => DemandRange,
): RequestListener {
  return (request, response) => {
    void (async () => {
      let wireRequest: WireRequest;
      try {
        wireRequest = await toWireRequest(request);
      } catch (error) {
        const result =
          error instanceof PayloadTooLargeError
            ? encodeApiFailure(PAYLOAD_TOO_LARGE_FAILURE)
            : encodeApiFailure(INVALID_REQUEST_FAILURE);
        sendWireResponse(response, result, request.method ?? "");
        return;
      }

      if (wireRequest.path === RUNTIME_STATUS_CONTRACT.path) {
        const parsed = RUNTIME_STATUS_CONTRACT.parseRequest(wireRequest);
        const result = parsed.ok
          ? RUNTIME_STATUS_CONTRACT.encodeResponse(await getRuntimeStatus(runtimeState))
          : diagnosticResponse(parsed.diagnostic, RUNTIME_STATUS_CONTRACT.allowedMethods);
        sendWireResponse(response, result, wireRequest.method);
        return;
      }
      if (wireRequest.path === LIST_RECIPES_CONTRACT.path) {
        const parsed = LIST_RECIPES_CONTRACT.parseRequest(wireRequest);
        const result = parsed.ok
          ? LIST_RECIPES_CONTRACT.encodeResponse(await listRecipeCatalog(recipeCatalog))
          : diagnosticResponse(parsed.diagnostic, LIST_RECIPES_CONTRACT.allowedMethods);
        sendWireResponse(response, result, wireRequest.method);
        return;
      }
      if (wireRequest.path === UPDATE_RECIPE_CONTRACT.path) {
        const parsed = UPDATE_RECIPE_CONTRACT.parseRequest(wireRequest);
        const result = parsed.ok
          ? UPDATE_RECIPE_CONTRACT.encodeResponse(
              await writes.run("recipes", parsed.value.record.sourceKey, parsed.value, (record) =>
                updateRecipeCatalog(record, recipeCatalog),
              ),
            )
          : diagnosticResponse(parsed.diagnostic, UPDATE_RECIPE_CONTRACT.allowedMethods);
        sendWireResponse(response, result, wireRequest.method);
        return;
      }
      if (wireRequest.path === LOAD_SETTINGS_CONTRACT.path) {
        const parsed = LOAD_SETTINGS_CONTRACT.parseRequest(wireRequest);
        const result = parsed.ok
          ? LOAD_SETTINGS_CONTRACT.encodeResponse(await loadEditableSettings(editableSettings))
          : diagnosticResponse(parsed.diagnostic, LOAD_SETTINGS_CONTRACT.allowedMethods);
        sendWireResponse(response, result, wireRequest.method);
        return;
      }
      if (wireRequest.path === UPDATE_SETTINGS_CONTRACT.path) {
        const parsed = UPDATE_SETTINGS_CONTRACT.parseRequest(wireRequest);
        const result = parsed.ok
          ? UPDATE_SETTINGS_CONTRACT.encodeResponse(
              await writes.run("settings", "settings", parsed.value, (record) =>
                updateEditableSettings(record, editableSettings),
              ),
            )
          : diagnosticResponse(parsed.diagnostic, UPDATE_SETTINGS_CONTRACT.allowedMethods);
        sendWireResponse(response, result, wireRequest.method);
        return;
      }
      if (wireRequest.path === FETCH_ORDERS_CONTRACT.path) {
        const parsed = FETCH_ORDERS_CONTRACT.parseRequest(wireRequest);
        const result = parsed.ok
          ? FETCH_ORDERS_CONTRACT.encodeResponse(await fetchPurchases())
          : diagnosticResponse(parsed.diagnostic, FETCH_ORDERS_CONTRACT.allowedMethods);
        sendWireResponse(response, result, wireRequest.method);
        return;
      }
      if (wireRequest.path === ORDER_LEDGER_CONTRACT.path) {
        const parsed = ORDER_LEDGER_CONTRACT.parseRequest(wireRequest);
        const result = parsed.ok
          ? ORDER_LEDGER_CONTRACT.encodeResponse(await listOrderLedger(orderLedger))
          : diagnosticResponse(parsed.diagnostic, ORDER_LEDGER_CONTRACT.allowedMethods);
        sendWireResponse(response, result, wireRequest.method);
        return;
      }
      if (wireRequest.path === SCHEDULE_DISCOVERY_CONTRACT.path) {
        const parsed = SCHEDULE_DISCOVERY_CONTRACT.parseRequest(wireRequest);
        const result = parsed.ok
          ? SCHEDULE_DISCOVERY_CONTRACT.encodeResponse(
              await discoverScheduleLines(parsed.value, customerDays, scheduleReads),
            )
          : diagnosticResponse(parsed.diagnostic, SCHEDULE_DISCOVERY_CONTRACT.allowedMethods);
        sendWireResponse(response, result, wireRequest.method);
        return;
      }
      if (wireRequest.path === SERVICE_PREVIEW_CONTRACT.path) {
        const parsed = SERVICE_PREVIEW_CONTRACT.parseRequest(wireRequest);
        const result = parsed.ok
          ? SERVICE_PREVIEW_CONTRACT.encodeResponse(
              await previewServiceDemand(parsed.value, customerDays, scheduleReads),
            )
          : diagnosticResponse(parsed.diagnostic, SERVICE_PREVIEW_CONTRACT.allowedMethods);
        sendWireResponse(response, result, wireRequest.method);
        return;
      }
      if (wireRequest.path === SOUP_MENU_PREVIEW_CONTRACT.path) {
        const parsed = SOUP_MENU_PREVIEW_CONTRACT.parseRequest(wireRequest);
        const result = parsed.ok
          ? SOUP_MENU_PREVIEW_CONTRACT.encodeResponse(
              await previewSoupMenu(
                parsed.value,
                customerDays,
                scheduleReads,
                recipeCatalog,
                approvedSoup.enabled,
                currentWeek().from,
              ),
            )
          : diagnosticResponse(parsed.diagnostic, SOUP_MENU_PREVIEW_CONTRACT.allowedMethods);
        sendWireResponse(response, result, wireRequest.method);
        return;
      }
      if (wireRequest.path === APPROVE_SOUP_CONTRACT.path) {
        const parsed = APPROVE_SOUP_CONTRACT.parseRequest(wireRequest);
        const result = parsed.ok
          ? APPROVE_SOUP_CONTRACT.encodeResponse(
              await writes.enqueue(() => approvedSoup.approve(parsed.value)),
            )
          : diagnosticResponse(parsed.diagnostic, APPROVE_SOUP_CONTRACT.allowedMethods);
        sendWireResponse(response, result, wireRequest.method);
        return;
      }
      if (wireRequest.path === APPROVED_SOUP_CONTRACT.path) {
        const parsed = APPROVED_SOUP_CONTRACT.parseRequest(wireRequest);
        const result = parsed.ok
          ? APPROVED_SOUP_CONTRACT.encodeResponse(approvedSoup.list(parsed.value))
          : diagnosticResponse(parsed.diagnostic, APPROVED_SOUP_CONTRACT.allowedMethods);
        sendWireResponse(response, result, wireRequest.method);
        return;
      }
      if (wireRequest.path === SAVE_SERVICE_SCHEDULE_CONTRACT.path) {
        const parsed = SAVE_SERVICE_SCHEDULE_CONTRACT.parseRequest(wireRequest);
        const result = parsed.ok
          ? SAVE_SERVICE_SCHEDULE_CONTRACT.encodeResponse(
              await writes.enqueue(() =>
                saveServiceSchedule(
                  parsed.value,
                  scheduleReads,
                  customerDays,
                  serviceSchedules,
                  currentWeek().from,
                ),
              ),
            )
          : diagnosticResponse(parsed.diagnostic, SAVE_SERVICE_SCHEDULE_CONTRACT.allowedMethods);
        sendWireResponse(response, result, wireRequest.method);
        return;
      }
      if (wireRequest.path === HEALTHY_MEALS_CONTRACT.path) {
        const parsed = HEALTHY_MEALS_CONTRACT.parseRequest(wireRequest);
        if (parsed.ok && parsed.value && parsed.value < currentWeek().from) {
          sendWireResponse(response, encodeApiFailure(INVALID_REQUEST_FAILURE), wireRequest.method);
          return;
        }
        const result = parsed.ok
          ? HEALTHY_MEALS_CONTRACT.encodeResponse(
              await deriveHealthyMeals(orderLedger, editableSettings, parsed.value),
            )
          : diagnosticResponse(parsed.diagnostic, HEALTHY_MEALS_CONTRACT.allowedMethods);
        sendWireResponse(response, result, wireRequest.method);
        return;
      }
      if (wireRequest.path === FREE_TASTINGS_CONTRACT.path) {
        const parsed = FREE_TASTINGS_CONTRACT.parseRequest(wireRequest);
        if (parsed.ok && parsed.value && parsed.value < currentWeek().from) {
          sendWireResponse(response, encodeApiFailure(INVALID_REQUEST_FAILURE), wireRequest.method);
          return;
        }
        const result = parsed.ok
          ? FREE_TASTINGS_CONTRACT.encodeResponse(
              await deriveFreeTastings(orderLedger, editableSettings, parsed.value),
            )
          : diagnosticResponse(parsed.diagnostic, FREE_TASTINGS_CONTRACT.allowedMethods);
        sendWireResponse(response, result, wireRequest.method);
        return;
      }
      if (wireRequest.path === LIST_CUSTOMERS_CONTRACT.path) {
        const parsed = LIST_CUSTOMERS_CONTRACT.parseRequest(wireRequest);
        const result = parsed.ok
          ? LIST_CUSTOMERS_CONTRACT.encodeResponse(await listCustomerDays(customerDays))
          : diagnosticResponse(parsed.diagnostic, LIST_CUSTOMERS_CONTRACT.allowedMethods);
        sendWireResponse(response, result, wireRequest.method);
        return;
      }
      if (wireRequest.path === UPDATE_CUSTOMER_CONTRACT.path) {
        const parsed = UPDATE_CUSTOMER_CONTRACT.parseRequest(wireRequest);
        const result = parsed.ok
          ? UPDATE_CUSTOMER_CONTRACT.encodeResponse(
              await writes.run(
                "customers",
                parsed.value.record.customerId,
                parsed.value,
                (record) => updateCustomerDays(record, customerDays),
              ),
            )
          : diagnosticResponse(parsed.diagnostic, UPDATE_CUSTOMER_CONTRACT.allowedMethods);
        sendWireResponse(response, result, wireRequest.method);
        return;
      }
      if (wireRequest.path === LIST_MENU_POSITIONS_CONTRACT.path) {
        const parsed = LIST_MENU_POSITIONS_CONTRACT.parseRequest(wireRequest);
        const result = parsed.ok
          ? LIST_MENU_POSITIONS_CONTRACT.encodeResponse(await listMenuPositions(menuPositions))
          : diagnosticResponse(parsed.diagnostic, LIST_MENU_POSITIONS_CONTRACT.allowedMethods);
        sendWireResponse(response, result, wireRequest.method);
        return;
      }
      if (wireRequest.path === CUSTOMER_MENUS_CONTRACT.path) {
        const parsed = CUSTOMER_MENUS_CONTRACT.parseRequest(wireRequest);
        const result = parsed.ok
          ? CUSTOMER_MENUS_CONTRACT.encodeResponse(
              await deriveCustomerMenus(customerDays, menuPositions),
            )
          : diagnosticResponse(parsed.diagnostic, CUSTOMER_MENUS_CONTRACT.allowedMethods);
        sendWireResponse(response, result, wireRequest.method);
        return;
      }
      if (wireRequest.path === PRODUCTION_LIST_CONTRACT.path) {
        const parsed = PRODUCTION_LIST_CONTRACT.parseRequest(wireRequest);
        const result = parsed.ok
          ? PRODUCTION_LIST_CONTRACT.encodeResponse(
              await deriveProductionList(menuPositions, recipeCatalog),
            )
          : diagnosticResponse(parsed.diagnostic, PRODUCTION_LIST_CONTRACT.allowedMethods);
        sendWireResponse(response, result, wireRequest.method);
        return;
      }
      if (wireRequest.path === UPDATE_MENU_POSITION_CONTRACT.path) {
        const parsed = UPDATE_MENU_POSITION_CONTRACT.parseRequest(wireRequest);
        const result = parsed.ok
          ? UPDATE_MENU_POSITION_CONTRACT.encodeResponse(
              await writes.run(
                "menuPositions",
                parsed.value.record.menuPositionId,
                parsed.value,
                (record) => updateMenuPosition(record, menuPositions, recipeCatalog),
              ),
            )
          : diagnosticResponse(parsed.diagnostic, UPDATE_MENU_POSITION_CONTRACT.allowedMethods);
        sendWireResponse(response, result, wireRequest.method);
        return;
      }
      sendWireResponse(response, encodeApiFailure(ROUTE_NOT_FOUND_FAILURE), wireRequest.method);
    })().catch((error: unknown) => {
      logger.error(
        {
          event: "api_request_failed",
          method: request.method ?? "",
          path: new URL(request.url ?? "/", "http://lodya.local").pathname,
        },
        error,
      );
      if (!response.headersSent) {
        const failure =
          error instanceof ConfigurationRequiredError
            ? encodeApiFailure(CONFIGURATION_REQUIRED_FAILURE)
            : error instanceof StoreUnavailableError
              ? encodeApiFailure(STORE_UNAVAILABLE_FAILURE)
              : encodeApiFailure(INTERNAL_ERROR_FAILURE);
        sendWireResponse(response, failure, request.method ?? "");
      } else {
        response.destroy();
      }
    });
  };
}
