import type { IncomingMessage, RequestListener, ServerResponse } from "node:http";

import {
  serviceWeek,
  encodeApiFailure,
  CONFIGURATION_REQUIRED_FAILURE,
  ConfigurationRequiredError,
  FREE_TASTINGS_CONTRACT,
  HEALTHY_MEALS_CONTRACT,
  INVALID_REQUEST_FAILURE,
  INTERNAL_ERROR_FAILURE,
  LIST_RECIPES_CONTRACT,
  PLANNING_WEEK_CONTRACT,
  ORDER_LEDGER_CONTRACT,
  FETCH_ORDERS_CONTRACT,
  SERVICE_PREVIEW_CONTRACT,
  SCHEDULE_DISCOVERY_CONTRACT,
  discoverScheduleLines,
  type ScheduleReadPort,
  SAVE_SERVICE_SCHEDULE_CONTRACT,
  previewServiceDemand,
  saveServiceSchedule,
  type ServiceSchedulePort,
  type OrderFetchPort,
  type CatalogSyncReport,
  listOrderLedger,
  deriveFreeTastings,
  deriveHealthyMeals,
  listRecipeCatalog,
  METHOD_NOT_ALLOWED_FAILURE,
  PAYLOAD_TOO_LARGE_FAILURE,
  ROUTE_NOT_FOUND_FAILURE,
  RUNTIME_STATUS_CONTRACT,
  UPDATE_RECIPE_CONTRACT,
  SYNC_CATALOG_CONTRACT,
  updateRecipeCatalog,
  STORE_UNAVAILABLE_FAILURE,
  StoreUnavailableError,
  getRuntimeStatus,
  type ContractDiagnostic,
  type CustomerDaysPort,
  type PlanningFiltersPort,
  type OrderLedgerPort,
  type OrderReportPort,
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
  filters: PlanningFiltersPort,
  refreshCatalog: () => Promise<CatalogSyncReport>,
  orderLedger: OrderLedgerPort & OrderReportPort,
  customerDays: CustomerDaysPort,
  runtimeState: RuntimeStatePort,
  fetchPurchases: OrderFetchPort,
  serviceSchedules: ServiceSchedulePort,
  scheduleReads: ScheduleReadPort,
  logger: RuntimeLogger = SILENT_RUNTIME_LOGGER,
  writes: WriteQueue = new WriteQueue(logger),
  today: () => string,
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
      if (wireRequest.path === PLANNING_WEEK_CONTRACT.path) {
        const parsed = PLANNING_WEEK_CONTRACT.parseRequest(wireRequest);
        const result = parsed.ok
          ? PLANNING_WEEK_CONTRACT.encodeResponse(serviceWeek(today()).from)
          : diagnosticResponse(parsed.diagnostic, PLANNING_WEEK_CONTRACT.allowedMethods);
        sendWireResponse(response, result, wireRequest.method);
        return;
      }
      if (wireRequest.path === SYNC_CATALOG_CONTRACT.path) {
        const parsed = SYNC_CATALOG_CONTRACT.parseRequest(wireRequest);
        const result = parsed.ok
          ? SYNC_CATALOG_CONTRACT.encodeResponse(await refreshCatalog())
          : diagnosticResponse(parsed.diagnostic, SYNC_CATALOG_CONTRACT.allowedMethods);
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
          ? ORDER_LEDGER_CONTRACT.encodeResponse(listOrderLedger(orderLedger, parsed.value))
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
              await previewServiceDemand(parsed.value, customerDays, scheduleReads, today()),
            )
          : diagnosticResponse(parsed.diagnostic, SERVICE_PREVIEW_CONTRACT.allowedMethods);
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
                  today(),
                ),
              ),
            )
          : diagnosticResponse(parsed.diagnostic, SAVE_SERVICE_SCHEDULE_CONTRACT.allowedMethods);
        sendWireResponse(response, result, wireRequest.method);
        return;
      }
      if (wireRequest.path === HEALTHY_MEALS_CONTRACT.path) {
        const parsed = HEALTHY_MEALS_CONTRACT.parseRequest(wireRequest);
        if (parsed.ok && parsed.value && parsed.value < serviceWeek(today()).from) {
          sendWireResponse(response, encodeApiFailure(INVALID_REQUEST_FAILURE), wireRequest.method);
          return;
        }
        const result = parsed.ok
          ? HEALTHY_MEALS_CONTRACT.encodeResponse(
              await deriveHealthyMeals(orderLedger, filters, parsed.value),
            )
          : diagnosticResponse(parsed.diagnostic, HEALTHY_MEALS_CONTRACT.allowedMethods);
        sendWireResponse(response, result, wireRequest.method);
        return;
      }
      if (wireRequest.path === FREE_TASTINGS_CONTRACT.path) {
        const parsed = FREE_TASTINGS_CONTRACT.parseRequest(wireRequest);
        if (parsed.ok && parsed.value && parsed.value < serviceWeek(today()).from) {
          sendWireResponse(response, encodeApiFailure(INVALID_REQUEST_FAILURE), wireRequest.method);
          return;
        }
        const result = parsed.ok
          ? FREE_TASTINGS_CONTRACT.encodeResponse(
              await deriveFreeTastings(orderLedger, filters, parsed.value),
            )
          : diagnosticResponse(parsed.diagnostic, FREE_TASTINGS_CONTRACT.allowedMethods);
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
