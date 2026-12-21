import { describe, expect, it } from "vitest";
import { createRecordEdit } from "../../shared/editing/record-state.js";
import { projectEditableSettings } from "./view-model.js";
describe("Settings projection", () => {
  it("projects two read-only tasting codes and one editable list", () => {
    const vm = projectEditableSettings([
      createRecordEdit({
        freeTastingSkus: ["FREE", "OTHER"],
        oneDayTastingSkus: [],
        healthyMealSkus: [],
        planningDateFrom: "2026-01-01",
        planningDateTo: "2026-01-07",
      }),
    ]);
    expect(vm.rows).toHaveLength(1);
    expect(vm.rows[0]?.cell).toMatchObject({ key: "healthyMealSkus", kind: "multiline" });
    expect(vm.tasting).toEqual([
      { label: "Free Tasting SKU", sku: "FREE" },
      { label: "1-Day Tasting SKU", sku: "" },
    ]);
  });
  it("represents the empty Settings state", () => {
    expect(projectEditableSettings([])).toEqual({ phase: "ready", rows: [] });
  });
});
