import { describe, expect, it } from "vitest";

import {
  encodeApiFailure,
  CONFIGURATION_REQUIRED_FAILURE,
  INTERNAL_ERROR_FAILURE,
  INVALID_REQUEST_FAILURE,
  METHOD_NOT_ALLOWED_FAILURE,
  PAYLOAD_TOO_LARGE_FAILURE,
  parseApiFailure,
  ROUTE_NOT_FOUND_FAILURE,
  STORE_UNAVAILABLE_FAILURE,
} from "./network-contract.js";
import { RUNTIME_STATUS, RUNTIME_STATUS_CONTRACT } from "./runtime-status.js";
import { LIST_RECIPES_CONTRACT } from "./recipe-catalog.js";
import { LOAD_SETTINGS_CONTRACT } from "./editable-settings.js";
import { ORDER_LEDGER_CONTRACT } from "./order-ledger.js";
import { LIST_CUSTOMERS_CONTRACT } from "./customer-days.js";
import { LIST_MENU_POSITIONS_CONTRACT } from "./menu-assignments.js";
import { CUSTOMER_MENUS_CONTRACT } from "./customer-menus.js";
import { PRODUCTION_LIST_CONTRACT } from "./production-list.js";
import { HEALTHY_MEALS_CONTRACT } from "./healthy-meals.js";
import { FREE_TASTINGS_CONTRACT } from "./free-tastings.js";

describe("Runtime Status Network Contract", () => {
  it("round trips the Frontend request through the Backend parser", () => {
    const request = RUNTIME_STATUS_CONTRACT.encodeRequest();

    expect(request).toEqual({
      method: "GET",
      path: "/api/status",
      headers: { accept: "application/json" },
      body: "",
    });
    expect(RUNTIME_STATUS_CONTRACT.parseRequest(request)).toEqual({
      ok: true,
      value: undefined,
    });
    expect(RUNTIME_STATUS_CONTRACT.parseRequest({ ...request, method: "HEAD" })).toEqual({
      ok: true,
      value: undefined,
    });
  });

  it.each([
    [{ ...RUNTIME_STATUS_CONTRACT.encodeRequest(), path: "/api/other" }, "ROUTE_NOT_FOUND"],
    [{ ...RUNTIME_STATUS_CONTRACT.encodeRequest(), method: "POST" }, "METHOD_NOT_ALLOWED"],
    [{ ...RUNTIME_STATUS_CONTRACT.encodeRequest(), body: "{}" }, "BODY_NOT_ALLOWED"],
  ] as const)("rejects an invalid request %#", (request, code) => {
    expect(RUNTIME_STATUS_CONTRACT.parseRequest(request)).toMatchObject({
      ok: false,
      diagnostic: { code },
    });
  });

  it("round trips the Backend response through the Frontend parser", () => {
    const response = RUNTIME_STATUS_CONTRACT.encodeResponse(RUNTIME_STATUS);

    expect(response).toEqual({
      status: 200,
      headers: { "content-type": "application/json; charset=utf-8" },
      body: '{"status":"ready","store":"sqlite","dataState":"present"}\n',
    });
    expect(RUNTIME_STATUS_CONTRACT.parseResponse(response)).toEqual({
      ok: true,
      value: RUNTIME_STATUS,
    });
    expect(
      RUNTIME_STATUS_CONTRACT.parseResponse(encodeApiFailure(ROUTE_NOT_FOUND_FAILURE)),
    ).toEqual({
      ok: false,
      diagnostic: ROUTE_NOT_FOUND_FAILURE.error,
    });
  });

  it.each([
    [
      { ...RUNTIME_STATUS_CONTRACT.encodeResponse(RUNTIME_STATUS), status: 500 },
      "INVALID_RESPONSE",
    ],
    [
      {
        ...RUNTIME_STATUS_CONTRACT.encodeResponse(RUNTIME_STATUS),
        headers: { "content-type": "text/plain" },
      },
      "INVALID_CONTENT_TYPE",
    ],
    [{ ...RUNTIME_STATUS_CONTRACT.encodeResponse(RUNTIME_STATUS), body: "{" }, "INVALID_JSON"],
    [
      {
        ...RUNTIME_STATUS_CONTRACT.encodeResponse(RUNTIME_STATUS),
        body: '{"status":"ready","store":"sqlite","path":"private"}',
      },
      "INVALID_RESPONSE",
    ],
  ] as const)("rejects an invalid response %#", (response, code) => {
    expect(RUNTIME_STATUS_CONTRACT.parseResponse(response)).toMatchObject({
      ok: false,
      diagnostic: { code },
    });
  });

  it("encodes stable API failures", () => {
    const notFound = encodeApiFailure(ROUTE_NOT_FOUND_FAILURE);
    expect(notFound).toEqual({
      status: 404,
      headers: { "content-type": "application/json; charset=utf-8" },
      body: `${JSON.stringify(ROUTE_NOT_FOUND_FAILURE)}\n`,
    });
    expect(parseApiFailure(notFound)).toEqual({ ok: true, value: ROUTE_NOT_FOUND_FAILURE });

    const notAllowed = encodeApiFailure(METHOD_NOT_ALLOWED_FAILURE, {
      allow: "GET, HEAD",
    });
    expect(notAllowed).toEqual({
      status: 405,
      headers: { "content-type": "application/json; charset=utf-8", allow: "GET, HEAD" },
      body: `${JSON.stringify(METHOD_NOT_ALLOWED_FAILURE)}\n`,
    });
    expect(parseApiFailure(notAllowed)).toEqual({
      ok: true,
      value: METHOD_NOT_ALLOWED_FAILURE,
    });

    for (const [status, failure] of [
      [400, INVALID_REQUEST_FAILURE],
      [413, PAYLOAD_TOO_LARGE_FAILURE],
      [409, CONFIGURATION_REQUIRED_FAILURE],
      [500, INTERNAL_ERROR_FAILURE],
      [503, STORE_UNAVAILABLE_FAILURE],
    ] as const) {
      const response = encodeApiFailure(failure);
      expect(response.status).toBe(status);
      expect(parseApiFailure(response)).toEqual({
        ok: true,
        value: failure,
      });
    }
  });

  it("parses declared failures through every read contract", () => {
    const response = encodeApiFailure(INTERNAL_ERROR_FAILURE);
    for (const contract of [
      RUNTIME_STATUS_CONTRACT,
      LIST_RECIPES_CONTRACT,
      LOAD_SETTINGS_CONTRACT,
      ORDER_LEDGER_CONTRACT,
      LIST_CUSTOMERS_CONTRACT,
      LIST_MENU_POSITIONS_CONTRACT,
      CUSTOMER_MENUS_CONTRACT,
      PRODUCTION_LIST_CONTRACT,
      HEALTHY_MEALS_CONTRACT,
      FREE_TASTINGS_CONTRACT,
    ]) {
      expect(contract.parseResponse(response)).toEqual({
        ok: false,
        diagnostic: INTERNAL_ERROR_FAILURE.error,
      });
    }
  });

  it.each([
    [{ ...encodeApiFailure(ROUTE_NOT_FOUND_FAILURE), body: "{" }, "INVALID_JSON"],
    [
      {
        ...encodeApiFailure(ROUTE_NOT_FOUND_FAILURE),
        headers: { "content-type": "text/plain" },
      },
      "INVALID_CONTENT_TYPE",
    ],
    [
      {
        ...encodeApiFailure(ROUTE_NOT_FOUND_FAILURE),
        body: '{"error":{"code":"UNKNOWN","message":"Wrong"}}',
      },
      "INVALID_RESPONSE",
    ],
  ] as const)("rejects an invalid API failure %#", (response, code) => {
    expect(parseApiFailure(response)).toMatchObject({ ok: false, diagnostic: { code } });
  });
});
