import type { IncomingMessage, RequestListener, ServerResponse } from "node:http";

import {
  encodeApiFailure,
  INVALID_REQUEST_FAILURE,
  LIST_CUSTOMERS_CONTRACT,
  LIST_RECIPES_CONTRACT,
  LOAD_SETTINGS_CONTRACT,
  ORDER_LEDGER_CONTRACT,
  loadEditableSettings,
  listOrderLedger,
  listCustomerDays,
  listRecipeCatalog,
  METHOD_NOT_ALLOWED_FAILURE,
  PAYLOAD_TOO_LARGE_FAILURE,
  ROUTE_NOT_FOUND_FAILURE,
  RUNTIME_STATUS,
  RUNTIME_STATUS_CONTRACT,
  UPDATE_RECIPE_CONTRACT,
  UPDATE_SETTINGS_CONTRACT,
  UPDATE_CUSTOMER_CONTRACT,
  updateEditableSettings,
  updateCustomerDays,
  updateRecipeCatalog,
  type ContractDiagnostic,
  type CustomerDaysPort,
  type EditableSettingsPort,
  type OrderLedgerPort,
  type RecipeCatalogPort,
  type WireRequest,
  type WireResponse,
} from "@lodya/core";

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
    return encodeApiFailure(405, METHOD_NOT_ALLOWED_FAILURE, {
      allow: allowedMethods.join(", "),
    });
  }
  if (diagnostic.code === "ROUTE_NOT_FOUND") {
    return encodeApiFailure(404, ROUTE_NOT_FOUND_FAILURE);
  }
  return encodeApiFailure(400, INVALID_REQUEST_FAILURE);
}

export function createApiHandler(
  recipeCatalog: RecipeCatalogPort,
  editableSettings: EditableSettingsPort,
  orderLedger: OrderLedgerPort,
  customerDays: CustomerDaysPort,
): RequestListener {
  return (request, response) => {
    void (async () => {
      let wireRequest: WireRequest;
      try {
        wireRequest = await toWireRequest(request);
      } catch (error) {
        const result =
          error instanceof PayloadTooLargeError
            ? encodeApiFailure(413, PAYLOAD_TOO_LARGE_FAILURE)
            : encodeApiFailure(400, INVALID_REQUEST_FAILURE);
        sendWireResponse(response, result, request.method ?? "");
        return;
      }

      if (wireRequest.path === RUNTIME_STATUS_CONTRACT.path) {
        const parsed = RUNTIME_STATUS_CONTRACT.parseRequest(wireRequest);
        const result = parsed.ok
          ? RUNTIME_STATUS_CONTRACT.encodeResponse(RUNTIME_STATUS)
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
              await updateRecipeCatalog(parsed.value, recipeCatalog),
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
              await updateEditableSettings(parsed.value, editableSettings),
            )
          : diagnosticResponse(parsed.diagnostic, UPDATE_SETTINGS_CONTRACT.allowedMethods);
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
              await updateCustomerDays(parsed.value, customerDays),
            )
          : diagnosticResponse(parsed.diagnostic, UPDATE_CUSTOMER_CONTRACT.allowedMethods);
        sendWireResponse(response, result, wireRequest.method);
        return;
      }
      sendWireResponse(
        response,
        encodeApiFailure(404, ROUTE_NOT_FOUND_FAILURE),
        wireRequest.method,
      );
    })().catch(() => {
      if (!response.headersSent) {
        sendWireResponse(
          response,
          encodeApiFailure(400, INVALID_REQUEST_FAILURE),
          request.method ?? "",
        );
      } else {
        response.destroy();
      }
    });
  };
}
