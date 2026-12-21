import { describe, expect, it } from "vitest";

import {
  validateEditableSettings,
  type EditableSettings,
  PLANNING_WEEK_CONTRACT as week,
} from "./editable-settings.js";

const SETTINGS: EditableSettings = {
  freeTastingSkus: ["FREE"],
  oneDayTastingSkus: ["ONE"],
  healthyMealSkus: ["HEALTHY-A", "HEALTHY-B"],
  planningDateFrom: "2026-01-01",
  planningDateTo: "2026-01-07",
};

describe("Workbook filters", () => {
  it("normalizes imported SKUs", () => {
    expect(
      validateEditableSettings({ ...SETTINGS, healthyMealSkus: [" HEALTHY-A ", "HEALTHY-B"] }),
    ).toEqual({ ok: true, settings: SETTINGS });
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

  it("rejects empty and duplicate SKUs", () => {
    const result = validateEditableSettings({ ...SETTINGS, healthyMealSkus: ["A", " ", "A"] });
    expect(result).toMatchObject({
      ok: false,
      diagnostics: [
        { code: "SKU_EMPTY", field: "healthyMealSkus", index: 1 },
        { code: "SKU_DUPLICATE", field: "healthyMealSkus", index: 2 },
      ],
    });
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

it("only accepts a Monday from the kitchen clock", () => {
  expect(week.parseRequest(week.encodeRequest()).ok).toBe(true);
  for (const patch of [{ method: "PUT" }, { body: "{}" }, { path: "/wrong" }])
    expect(week.parseRequest({ ...week.encodeRequest(), ...patch }).ok).toBe(false);
  const response = week.encodeResponse("2026-12-21");
  expect(week.parseResponse(response)).toEqual({ ok: true, value: "2026-12-21" });
  for (const patch of [{ headers: {} }, { body: "{" }, { body: '"2026-12-22"' }, { body: "null" }])
    expect(week.parseResponse({ ...response, ...patch }).ok).toBe(false);
});
