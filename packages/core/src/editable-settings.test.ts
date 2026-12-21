import { describe, expect, it } from "vitest";

import {
  LOAD_SETTINGS_CONTRACT,
  UPDATE_SETTINGS_CONTRACT,
  isEditableSettings,
  loadEditableSettings,
  updateEditableSettings,
  validateEditableSettings,
  type EditableSettings,
  type EditableSettingsPort,
} from "./editable-settings.js";

const SETTINGS: EditableSettings = {
  freeTastingSkus: ["FREE"],
  oneDayTastingSkus: ["ONE"],
  healthyMealSkus: ["HEALTHY-A", "HEALTHY-B"],
  planningDateFrom: "2026-01-01",
  planningDateTo: "2026-01-07",
};

class FakePort implements EditableSettingsPort {
  replacements: EditableSettings[] = [];
  constructor(readonly settings: EditableSettings | null) {}
  load() {
    return this.settings;
  }
  replace(settings: EditableSettings) {
    this.replacements.push(settings);
  }
}

describe("Editable Settings", () => {
  it("loads and replaces normalized settings through one Port call", async () => {
    const port = new FakePort(SETTINGS);
    await expect(loadEditableSettings(port)).resolves.toEqual({
      state: "available",
      settings: SETTINGS,
    });
    await expect(
      updateEditableSettings({ ...SETTINGS, healthyMealSkus: [" HEALTHY-A ", "HEALTHY-B"] }, port),
    ).resolves.toEqual({ outcome: "updated", settings: SETTINGS });
    expect(port.replacements).toEqual([SETTINGS]);
  });

  it("returns an explicit empty snapshot when settings are absent", async () => {
    await expect(loadEditableSettings(new FakePort(null))).resolves.toEqual({ state: "empty" });
  });

  it("accepts empty lists, equal dates, and one SKU in different lists", () => {
    expect(
      validateEditableSettings({
        freeTastingSkus: ["SHARED"],
        oneDayTastingSkus: ["SHARED"],
        healthyMealSkus: [],
        planningDateFrom: "2026-02-01",
        planningDateTo: "2026-02-01",
      }),
    ).toMatchObject({ ok: true });
  });

  it("rejects empty and duplicate SKUs without a Port write", async () => {
    const port = new FakePort(SETTINGS);
    const result = await updateEditableSettings(
      { ...SETTINGS, healthyMealSkus: ["A", " ", "A"] },
      port,
    );
    expect(result).toMatchObject({
      outcome: "invalid",
      diagnostics: [
        { code: "SKU_EMPTY", field: "healthyMealSkus", index: 1 },
        { code: "SKU_DUPLICATE", field: "healthyMealSkus", index: 2 },
      ],
    });
    expect(port.replacements).toEqual([]);
  });

  it.each([
    [{ ...SETTINGS, planningDateFrom: "2026-02-30" }, "DATE_INVALID"],
    [{ ...SETTINGS, planningDateTo: "01/07/2026" }, "DATE_INVALID"],
    [
      { ...SETTINGS, planningDateFrom: "2026-02-02", planningDateTo: "2026-02-01" },
      "DATE_RANGE_INVALID",
    ],
  ] as const)("rejects invalid calendar settings %#", (candidate, code) => {
    expect(validateEditableSettings(candidate)).toMatchObject({
      ok: false,
      diagnostics: [{ code }],
    });
  });
});

describe("Editable Settings contracts", () => {
  it("round trips read and update exchanges", () => {
    expect(LOAD_SETTINGS_CONTRACT.parseRequest(LOAD_SETTINGS_CONTRACT.encodeRequest())).toEqual({
      ok: true,
      value: undefined,
    });
    expect(
      LOAD_SETTINGS_CONTRACT.parseResponse(
        LOAD_SETTINGS_CONTRACT.encodeResponse({ state: "available", settings: SETTINGS }),
      ),
    ).toEqual({ ok: true, value: { state: "available", settings: SETTINGS } });
    expect(
      LOAD_SETTINGS_CONTRACT.parseResponse(
        LOAD_SETTINGS_CONTRACT.encodeResponse({ state: "empty" }),
      ),
    ).toEqual({ ok: true, value: { state: "empty" } });
    expect(
      UPDATE_SETTINGS_CONTRACT.parseRequest(
        UPDATE_SETTINGS_CONTRACT.encodeRequest({
          editSessionId: "test",
          sequence: 1,
          record: { healthyMealSkus: SETTINGS.healthyMealSkus },
        }),
      ),
    ).toEqual({
      ok: true,
      value: {
        editSessionId: "test",
        sequence: 1,
        record: { healthyMealSkus: SETTINGS.healthyMealSkus },
      },
    });
    for (const result of [
      { outcome: "updated", settings: SETTINGS },
      {
        outcome: "invalid",
        diagnostics: [
          {
            code: "DATE_RANGE_INVALID",
            field: "planningDateTo",
            index: null,
            message: "Invalid range.",
          },
        ],
      },
    ] as const) {
      expect(
        UPDATE_SETTINGS_CONTRACT.parseResponse(
          UPDATE_SETTINGS_CONTRACT.encodeResponse({
            outcome: "completed",
            sequence: 1,
            result: result,
          }),
        ),
      ).toEqual({ ok: true, value: { outcome: "completed", sequence: 1, result } });
    }
  });

  it("rejects malformed settings shapes", () => {
    for (const value of [
      null,
      { ...SETTINGS, extra: true },
      { ...SETTINGS, healthyMealSkus: [1] },
      { ...SETTINGS, planningDateFrom: 1 },
      { ...SETTINGS, planningDateTo: null },
    ]) {
      expect(isEditableSettings(value)).toBe(false);
    }
    expect(isEditableSettings(SETTINGS)).toBe(true);
  });

  it("rejects invalid routes, methods, bodies, JSON, content types, and statuses", () => {
    const load = LOAD_SETTINGS_CONTRACT.encodeRequest();
    expect(LOAD_SETTINGS_CONTRACT.parseRequest({ ...load, path: "/wrong" })).toMatchObject({
      ok: false,
      diagnostic: { code: "ROUTE_NOT_FOUND" },
    });
    expect(LOAD_SETTINGS_CONTRACT.parseRequest({ ...load, method: "POST" })).toMatchObject({
      ok: false,
      diagnostic: { code: "METHOD_NOT_ALLOWED" },
    });
    expect(LOAD_SETTINGS_CONTRACT.parseRequest({ ...load, body: "x" })).toMatchObject({
      ok: false,
      diagnostic: { code: "BODY_NOT_ALLOWED" },
    });
    const update = UPDATE_SETTINGS_CONTRACT.encodeRequest({
      editSessionId: "test",
      sequence: 1,
      record: { healthyMealSkus: SETTINGS.healthyMealSkus },
    });
    expect(UPDATE_SETTINGS_CONTRACT.parseRequest({ ...update, path: "/wrong" })).toMatchObject({
      ok: false,
      diagnostic: { code: "ROUTE_NOT_FOUND" },
    });
    expect(UPDATE_SETTINGS_CONTRACT.parseRequest({ ...update, method: "POST" })).toMatchObject({
      ok: false,
      diagnostic: { code: "METHOD_NOT_ALLOWED" },
    });
    expect(UPDATE_SETTINGS_CONTRACT.parseRequest({ ...update, headers: {} })).toMatchObject({
      ok: false,
      diagnostic: { code: "INVALID_CONTENT_TYPE" },
    });
    expect(UPDATE_SETTINGS_CONTRACT.parseRequest({ ...update, body: "{" })).toMatchObject({
      ok: false,
      diagnostic: { code: "INVALID_JSON" },
    });
    expect(UPDATE_SETTINGS_CONTRACT.parseRequest({ ...update, body: "{}" })).toMatchObject({
      ok: false,
      diagnostic: { code: "INVALID_REQUEST" },
    });
    const response = UPDATE_SETTINGS_CONTRACT.encodeResponse({
      outcome: "completed",
      sequence: 1,
      result: {
        outcome: "updated",
        settings: SETTINGS,
      },
    });
    expect(UPDATE_SETTINGS_CONTRACT.parseResponse({ ...response, status: 422 })).toMatchObject({
      ok: false,
      diagnostic: { code: "INVALID_RESPONSE" },
    });
  });

  it("rejects malformed read and update response classes", () => {
    const load = LOAD_SETTINGS_CONTRACT.encodeResponse({ state: "available", settings: SETTINGS });
    for (const response of [
      { ...load, status: 500 },
      { ...load, headers: {} },
      { ...load, body: "{" },
      { ...load, body: "{}" },
    ]) {
      expect(LOAD_SETTINGS_CONTRACT.parseResponse(response)).toMatchObject({ ok: false });
    }
    const updated = UPDATE_SETTINGS_CONTRACT.encodeResponse({
      outcome: "completed",
      sequence: 1,
      result: {
        outcome: "updated",
        settings: SETTINGS,
      },
    });
    for (const response of [
      { ...updated, status: 500 },
      { ...updated, headers: {} },
      { ...updated, body: "{" },
      { ...updated, body: '{"outcome":"updated","settings":{}}' },
      {
        ...updated,
        status: 422,
        body: '{"outcome":"invalid","diagnostics":[null]}',
      },
      {
        ...updated,
        status: 422,
        body: '{"outcome":"invalid","diagnostics":[{"code":"WRONG","field":"planningDateTo","index":null,"message":"x"}]}',
      },
    ]) {
      expect(UPDATE_SETTINGS_CONTRACT.parseResponse(response)).toMatchObject({ ok: false });
    }
  });
});
