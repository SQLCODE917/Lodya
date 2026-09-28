import type { IncomingMessage, RequestListener, ServerResponse } from "node:http";

import {
  encodeApiFailure,
  METHOD_NOT_ALLOWED_FAILURE,
  ROUTE_NOT_FOUND_FAILURE,
  RUNTIME_STATUS,
  RUNTIME_STATUS_CONTRACT,
  type WireRequest,
  type WireResponse,
} from "@lodya/core";

function toWireRequest(request: IncomingMessage): WireRequest {
  const headers: Record<string, string> = {};
  for (const [name, value] of Object.entries(request.headers)) {
    if (typeof value === "string") headers[name] = value;
    else if (value !== undefined) headers[name] = value.join(", ");
  }
  return {
    method: request.method ?? "",
    path: new URL(request.url ?? "/", "http://lodya.local").pathname,
    headers,
    body: "",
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

export function createApiHandler(): RequestListener {
  return (request, response) => {
    const wireRequest = toWireRequest(request);
    if (wireRequest.path === RUNTIME_STATUS_CONTRACT.path) {
      const parsed = RUNTIME_STATUS_CONTRACT.parseRequest(wireRequest);
      if (!parsed.ok) {
        const responseValue =
          parsed.diagnostic.code === "METHOD_NOT_ALLOWED"
            ? encodeApiFailure(405, METHOD_NOT_ALLOWED_FAILURE, {
                allow: RUNTIME_STATUS_CONTRACT.allowedMethods.join(", "),
              })
            : encodeApiFailure(404, ROUTE_NOT_FOUND_FAILURE);
        sendWireResponse(response, responseValue, wireRequest.method);
        return;
      }
      sendWireResponse(
        response,
        RUNTIME_STATUS_CONTRACT.encodeResponse(RUNTIME_STATUS),
        wireRequest.method,
      );
      return;
    }
    sendWireResponse(response, encodeApiFailure(404, ROUTE_NOT_FOUND_FAILURE), wireRequest.method);
  };
}
