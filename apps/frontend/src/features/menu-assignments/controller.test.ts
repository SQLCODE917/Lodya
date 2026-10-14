import { describe, expect, it } from "vitest";
import type { MenuPosition } from "@lodya/core";
import { changeMenuCell } from "./controller.js";
const position: MenuPosition = {
  menuPositionId: "menu:2",
  customerId: "customer:2",
  customerDisplayName: "Name",
  sourceRow: 2,
  position: 1,
  displayGroup: 1,
  assignments: {
    monday: { planningDay: "monday", dishName: "Rice", recipeSourceKey: "recipe" },
    tuesday: null,
    wednesday: null,
    thursday: null,
    friday: null,
    saturday: null,
    sunday: null,
    nextMonday: null,
  },
};
const entry = { position, warnings: [] };
describe("Menu cell actions", () => {
  it("changes Display Group while preserving identity", () => {
    expect(changeMenuCell(entry, "displayGroup", "3").position).toEqual({
      ...position,
      displayGroup: 3,
    });
  });
  it("creates and clears optional dish assignments for Core resolution", () => {
    const changed = changeMenuCell(entry, "tuesday", "Soup");
    expect(changed.position.assignments.tuesday).toEqual({
      planningDay: "tuesday",
      dishName: "Soup",
      recipeSourceKey: null,
    });
    expect(changeMenuCell(changed, "tuesday", "").position.assignments.tuesday).toBeNull();
    expect(changed.position.customerId).toBe(position.customerId);
  });
  it("ignores unchanged and unknown fields", () => {
    expect(changeMenuCell(entry, "displayGroup", "1")).toBe(entry);
    expect(changeMenuCell(entry, "monday", "Rice")).toBe(entry);
    expect(changeMenuCell(entry, "unknown", "value")).toBe(entry);
  });
});
