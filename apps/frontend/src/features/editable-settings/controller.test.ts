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
  it("maps multiline SKUs, empty lists, and dates without changing other fields", () => {
    expect(changeSettingsCell(settings, "healthyMealSkus", "ONE\r\nTWO").healthyMealSkus).toEqual([
      "ONE",
      "TWO",
    ]);
    expect(changeSettingsCell(settings, "freeTastingSkus", "").freeTastingSkus).toEqual([]);
    expect(changeSettingsCell(settings, "planningDateFrom", "2026-02-01")).toEqual({
      ...settings,
      planningDateFrom: "2026-02-01",
    });
    expect(changeSettingsCell(settings, "planningDateTo", "2026-02-07").planningDateTo).toBe(
      "2026-02-07",
    );
  });
  it("deduplicates unchanged and unknown fields", () => {
    expect(changeSettingsCell(settings, "freeTastingSkus", "FREE")).toBe(settings);
    expect(changeSettingsCell(settings, "planningDateFrom", "2026-01-01")).toBe(settings);
    expect(changeSettingsCell(settings, "unknown", "value")).toBe(settings);
  });
});
