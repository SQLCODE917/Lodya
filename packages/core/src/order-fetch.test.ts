import { expect, it } from "vitest";
import { FETCH_ORDERS_CONTRACT as contract } from "./order-fetch.js";
import { encodeApiFailure, STORE_UNAVAILABLE_FAILURE } from "./network-contract.js";

const request = contract.encodeRequest();
const report = {
  pages: 1,
  changed: true,
  added: 2,
  existing: 3,
  testOrders: 0,
  warnings: [],
  errors: ["field"],
};
const response = contract.encodeResponse(report);

it("round trips a fetch command and complete or interrupted reports", () => {
  expect(contract.parseRequest(request)).toEqual({ ok: true, value: undefined });
  for (const value of [report, { ...report, failure: "Stopped on page 2" }]) {
    expect(contract.parseResponse(contract.encodeResponse(value))).toEqual({ ok: true, value });
  }
});

it.each([
  [{ method: "GET" }, "METHOD_NOT_ALLOWED"],
  [{ path: "/other" }, "ROUTE_NOT_FOUND"],
  [{ headers: { "content-type": "text/plain" } }, "INVALID_CONTENT_TYPE"],
  [{ body: "{" }, "INVALID_JSON"],
  [{ body: '{"apiKey":"private"}' }, "INVALID_REQUEST"],
  [{ body: "[]" }, "INVALID_REQUEST"],
  [{ body: "null" }, "INVALID_REQUEST"],
] as const)("rejects a malformed fetch command %#", (patch, code) => {
  expect(contract.parseRequest({ ...request, ...patch })).toMatchObject({
    ok: false,
    diagnostic: { code },
  });
});

it("rejects malformed reports and recognizes service failures", () => {
  for (const value of [
    null,
    {},
    { ...report, added: -1 },
    { ...report, changed: false },
    { ...report, changed: null },
    { ...report, pages: 1.1 },
    { ...report, extra: "" },
    { ...report, warnings: [false] },
    { ...report, failure: null },
  ]) {
    expect(contract.parseResponse({ ...response, body: JSON.stringify(value) })).toMatchObject({
      ok: false,
      diagnostic: { code: "INVALID_RESPONSE" },
    });
  }
  for (const [wire, code] of [
    [{ ...response, body: "" }, "INVALID_JSON"],
    [{ ...response, headers: {} }, "INVALID_CONTENT_TYPE"],
    [encodeApiFailure(STORE_UNAVAILABLE_FAILURE), "STORE_UNAVAILABLE"],
  ] as const) {
    expect(contract.parseResponse(wire)).toMatchObject({ ok: false, diagnostic: { code } });
  }
});
