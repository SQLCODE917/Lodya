import { describe, expect, it } from "vitest";

import {
  encodeApiFailure,
  INVALID_REQUEST_FAILURE,
  METHOD_NOT_ALLOWED_FAILURE,
  PAYLOAD_TOO_LARGE_FAILURE,
  parseApiFailure,
  ROUTE_NOT_FOUND_FAILURE,
} from "./network-contract.js";
import { RUNTIME_STATUS, RUNTIME_STATUS_CONTRACT } from "./runtime-status.js";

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
      body: '{"status":"ready","store":"sqlite"}\n',
    });
    expect(RUNTIME_STATUS_CONTRACT.parseResponse(response)).toEqual({
      ok: true,
      value: RUNTIME_STATUS,
    });
    expect(
      RUNTIME_STATUS_CONTRACT.parseResponse(encodeApiFailure(404, ROUTE_NOT_FOUND_FAILURE)),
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
    const notFound = encodeApiFailure(404, ROUTE_NOT_FOUND_FAILURE);
    expect(notFound).toEqual({
      status: 404,
      headers: { "content-type": "application/json; charset=utf-8" },
      body: `${JSON.stringify(ROUTE_NOT_FOUND_FAILURE)}\n`,
    });
    expect(parseApiFailure(notFound)).toEqual({ ok: true, value: ROUTE_NOT_FOUND_FAILURE });

    const notAllowed = encodeApiFailure(405, METHOD_NOT_ALLOWED_FAILURE, {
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
    ] as const) {
      expect(parseApiFailure(encodeApiFailure(status, failure))).toEqual({
        ok: true,
        value: failure,
      });
    }
  });

  it.each([
    [{ ...encodeApiFailure(404, ROUTE_NOT_FOUND_FAILURE), body: "{" }, "INVALID_JSON"],
    [
      {
        ...encodeApiFailure(404, ROUTE_NOT_FOUND_FAILURE),
        headers: { "content-type": "text/plain" },
      },
      "INVALID_CONTENT_TYPE",
    ],
    [
      {
        ...encodeApiFailure(404, ROUTE_NOT_FOUND_FAILURE),
        body: '{"error":{"code":"UNKNOWN","message":"Wrong"}}',
      },
      "INVALID_RESPONSE",
    ],
  ] as const)("rejects an invalid API failure %#", (response, code) => {
    expect(parseApiFailure(response)).toMatchObject({ ok: false, diagnostic: { code } });
  });
});
