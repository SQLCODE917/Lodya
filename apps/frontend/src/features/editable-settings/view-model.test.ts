import { describe, expect, it } from "vitest";
import { createRecordEdit } from "../../shared/editing/record-state.js";
import { projectEditableSettings } from "./view-model.js";
describe("Settings projection", () => {
  it("projects three SKU lists and two native dates", () => {
    const vm = projectEditableSettings([
      createRecordEdit({
        freeTastingSkus: ["FREE", "OTHER"],
        oneDayTastingSkus: [],
        healthyMealSkus: [],
        planningDateFrom: "2026-01-01",
        planningDateTo: "2026-01-07",
      }),
    ]);
    expect(vm.rows).toHaveLength(5);
    expect(vm.rows[0]?.cell).toMatchObject({ value: "FREE\nOTHER", kind: "multiline" });
    expect(vm.rows[3]?.cell).toMatchObject({
      key: "planningDateFrom",
      kind: "date",
      required: true,
    });
  });
  it("represents the empty Settings state", () => {
    expect(projectEditableSettings([])).toEqual({ phase: "ready", rows: [] });
  });
});
