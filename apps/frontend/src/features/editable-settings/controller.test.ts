import { describe, expect, it } from "vitest";
import type { EditableSettings } from "@lodya/core";
import { changeSettingsCell } from "./controller.js";
const settings: EditableSettings = {
  freeTastingSkus: ["FREE"],
  oneDayTastingSkus: [],
  healthyMealSkus: [],
  planningDateFrom: "2026-01-01",
  planningDateTo: "2026-01-07",
};
describe("Settings cell actions", () => {
  it("only accepts edits to Healthy Meal SKUs", () => {
    expect(changeSettingsCell(settings, "healthyMealSkus", "ONE\r\nTWO").healthyMealSkus).toEqual([
      "ONE",
      "TWO",
    ]);
    for (const key of [
      "freeTastingSkus",
      "oneDayTastingSkus",
      "planningDateFrom",
      "planningDateTo",
    ])
      expect(changeSettingsCell(settings, key, "override")).toBe(settings);
    expect(
      changeSettingsCell({ ...settings, healthyMealSkus: ["A"] }, "healthyMealSkus", ""),
    ).toEqual(settings);
  });
  it("deduplicates unchanged and unknown fields", () => {
    expect(changeSettingsCell(settings, "freeTastingSkus", "FREE")).toBe(settings);
    expect(changeSettingsCell(settings, "planningDateFrom", "2026-01-01")).toBe(settings);
    expect(changeSettingsCell(settings, "unknown", "value")).toBe(settings);
  });
});
