import type { RequestListener, ServerResponse } from "node:http";

import { RUNTIME_STATUS } from "@lodya/core";

function sendJson(response: ServerResponse, status: number, value: unknown, method?: string): void {
  const body = Buffer.from(`${JSON.stringify(value)}\n`);
  response.writeHead(status, {
    "content-length": body.byteLength,
    "content-type": "application/json; charset=utf-8",
  });
  response.end(method === "HEAD" ? undefined : body);
}

export function createApiHandler(): RequestListener {
  return (request, response) => {
    const pathname = new URL(request.url ?? "/", "http://lodya.local").pathname;
    if (pathname === "/api/status") {
      if (request.method !== "GET" && request.method !== "HEAD") {
        response.setHeader("allow", "GET, HEAD");
        sendJson(
          response,
          405,
          { error: { code: "METHOD_NOT_ALLOWED", message: "Method not allowed." } },
          request.method,
        );
        return;
      }
      sendJson(response, 200, RUNTIME_STATUS, request.method);
      return;
    }
    sendJson(
      response,
      404,
      { error: { code: "ROUTE_NOT_FOUND", message: "The requested local route was not found." } },
      request.method,
    );
  };
}
