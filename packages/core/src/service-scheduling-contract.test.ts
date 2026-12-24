import { expect, it } from "vitest";
import { encodeApiFailure, STORE_UNAVAILABLE_FAILURE } from "./network-contract.js";
import {
  SAVE_SERVICE_SCHEDULE_CONTRACT,
  SCHEDULE_DISCOVERY_CONTRACT,
  SERVICE_PREVIEW_CONTRACT,
} from "./service-scheduling-contract.js";

const command = {
  lineId: 2,
  customerId: "synthetic-recipient",
  date: "2027-01-08",
  mealPlanDay: 1,
  expectedRevision: null,
};

it("round-trips save and preview commands and outcomes", () => {
  const save = SAVE_SERVICE_SCHEDULE_CONTRACT;
  expect(save.parseRequest(save.encodeRequest(command))).toEqual({ ok: true, value: command });
  const { expectedRevision: _, date, mealPlanDay, ...values } = command;
  const result = {
    outcome: "saved",
    schedule: {
      ...values,
      days: [{ date, mealPlanDay, skipped: false }],
      closed: false,
      revision: 1,
    },
  } as const;
  expect(save.parseResponse(save.encodeResponse(result))).toEqual({ ok: true, value: result });

  const preview = SERVICE_PREVIEW_CONTRACT;
  const range = { from: "2027-01-08", through: "2027-01-08" };
  expect(preview.parseRequest(preview.encodeRequest(range))).toEqual({ ok: true, value: range });
  expect(preview.parseRequest({ ...preview.encodeRequest(range), body: "null" })).toMatchObject({
    ok: false,
    diagnostic: { code: "INVALID_REQUEST" },
  });
  const ready = {
    outcome: "ready",
    preview: {
      today: "2027-01-08",
      overlaps: [],
      customers: [{ customerId: command.customerId, displayName: "Recipient" }],
      lines: [
        {
          lineId: 2,
          orderNumber: "SYNTHETIC-2",
          sku: "PACKAGE",
          productName: "Meal Package",
          quantity: 1,
          entitlement: {
            evidence: { origin: "manual", quantity: 1, rule: null, purchase: { kind: "unknown" } },

            status: "review",
            days: null,
            reason: "Package length unknown.",
          },
          orderName: "Test Buyer",
          schedule: result.schedule,
        },
      ],
      demand: [
        {
          date: "2027-01-08",
          customerId: command.customerId,
          lineId: 2,
          mealPlanDay: 1,
        },
      ],
    },
  } as const;
  expect(preview.parseResponse(preview.encodeResponse(ready))).toEqual({ ok: true, value: ready });
  const discovery = SCHEDULE_DISCOVERY_CONTRACT;
  const query = { search: "PACKAGE", status: "review", page: 0, selectedLineId: 2 } as const;
  expect(discovery.parseRequest(discovery.encodeRequest(query))).toEqual({
    ok: true,
    value: query,
  });
  const page = { ...ready.preview, total: 1, page: 0, selected: ready.preview.lines[0] };
  const { demand: _demand, today: _today, overlaps: _overlaps, ...found } = page;
  expect(discovery.parseResponse(discovery.encodeResponse(found))).toEqual({
    ok: true,
    value: found,
  });
  const rejected = { outcome: "rejected", reason: "Choose an existing Customer." } as const;
  expect(save.parseResponse(save.encodeResponse(rejected))).toEqual({ ok: true, value: rejected });
  expect(preview.parseResponse(preview.encodeResponse(rejected))).toEqual({
    ok: true,
    value: rejected,
  });
});

it("rejects malformed save requests and preview shapes with typed diagnostics", () => {
  const save = SAVE_SERVICE_SCHEDULE_CONTRACT;
  const request = save.encodeRequest(command);
  for (const [overrides, code] of [
    [{ path: "/absent" }, "ROUTE_NOT_FOUND"],
    [{ method: "GET" }, "METHOD_NOT_ALLOWED"],
    [{ headers: {} }, "INVALID_CONTENT_TYPE"],
    [{ body: "[" }, "INVALID_JSON"],
    [{ body: "null" }, "INVALID_REQUEST"],
    [{ body: JSON.stringify({ ...command, lineId: "2" }) }, "INVALID_REQUEST"],
    [{ body: JSON.stringify({ ...command, expectedRevision: undefined }) }, "INVALID_REQUEST"],
    [{ body: JSON.stringify({ ...command, mealPlanDay: "1" }) }, "INVALID_REQUEST"],
    [{ body: JSON.stringify({ ...command, unexpected: 1 }) }, "INVALID_REQUEST"],
  ] as const) {
    expect(save.parseRequest({ ...request, ...overrides })).toMatchObject({
      ok: false,
      diagnostic: { code },
    });
  }
  const preview = SERVICE_PREVIEW_CONTRACT;
  const response = preview.encodeResponse({
    outcome: "ready",
    preview: { today: "2027-01-08", overlaps: [], customers: [], lines: [], demand: [] },
  });
  expect(preview.parseResponse({ ...response, body: "{" })).toMatchObject({
    ok: false,
    diagnostic: { code: "INVALID_JSON" },
  });
  expect(
    preview.parseResponse({
      ...response,
      body: JSON.stringify({
        outcome: "ready",
        preview: {
          today: "2027-01-08",
          overlaps: [],
          customers: [],
          lines: [],
          demand: [
            {
              date: "2027-01-08",
              customerId: null,
              lineIds: [],
              mealPlanDay: null,
              status: "unknown",
            },
          ],
        },
      }),
    }),
  ).toMatchObject({ ok: false, diagnostic: { code: "INVALID_RESPONSE" } });
  expect(preview.parseResponse(encodeApiFailure(STORE_UNAVAILABLE_FAILURE))).toMatchObject({
    ok: false,
    diagnostic: { code: "STORE_UNAVAILABLE" },
  });
});

it("rejects old allowance commands and invalid purchased days", () => {
  const save = SAVE_SERVICE_SCHEDULE_CONTRACT;
  const wire = save.encodeRequest(command);
  expect(
    save.parseRequest({ ...wire, body: JSON.stringify({ ...command, deliveryAllowance: 30 }) }),
  ).toMatchObject({ ok: false, diagnostic: { code: "INVALID_REQUEST" } });
  const valid = SERVICE_PREVIEW_CONTRACT.encodeResponse({
    outcome: "ready",
    preview: {
      today: "2027-01-08",
      overlaps: [],
      customers: [],
      demand: [],
      lines: [
        {
          lineId: 2,
          orderNumber: "test",
          orderName: "Buyer",
          productName: "Package",
          quantity: 1,
          sku: "X",
          entitlement: {
            evidence: {
              origin: "squarespace",
              quantity: 1,
              rule: { kind: "fixed", days: 30 },
              purchase: { kind: "fixed", days: 30 },
            },

            status: "confirmed",
            days: 30,
            reason: null,
          },
          schedule: null,
        },
      ],
    },
  });
  expect(SERVICE_PREVIEW_CONTRACT.parseResponse(valid).ok).toBe(true);
  expect(
    SERVICE_PREVIEW_CONTRACT.parseResponse({
      ...valid,
      body: valid.body.replace('"days":30', '"days":41'),
    }),
  ).toMatchObject({ ok: false, diagnostic: { code: "INVALID_RESPONSE" } });
});

it("requires a single explicit closure decision for a saved revision", () => {
  const save = SAVE_SERVICE_SCHEDULE_CONTRACT;
  const change = { lineId: 2, closed: true, expectedRevision: 1 };
  const request = save.encodeRequest(change);
  expect(save.parseRequest(request)).toEqual({ ok: true, value: change });
  for (const invalid of [
    { closed: 1 },
    { expectedRevision: null },
    { expectedRevision: 0 },
    { ...command, expectedRevision: 1 },
  ]) {
    expect(
      save.parseRequest({ ...request, body: JSON.stringify({ ...change, ...invalid }) }),
    ).toMatchObject({ ok: false, diagnostic: { code: "INVALID_REQUEST" } });
  }
  const response = save.encodeResponse({
    outcome: "saved",
    schedule: { lineId: 2, customerId: "recipient", days: [], closed: true, revision: 2 },
  });
  expect(
    save.parseResponse({ ...response, body: response.body.replace('"closed":true', '"closed":1') }),
  ).toMatchObject({ ok: false, diagnostic: { code: "INVALID_RESPONSE" } });
});
