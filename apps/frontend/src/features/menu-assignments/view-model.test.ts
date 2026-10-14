import { describe, expect, it } from "vitest";
import type { MenuPosition } from "@lodya/core";
import { createRecordEdit } from "../../shared/editing/record-state.js";
import { projectMenuAssignments } from "./view-model.js";
const position: MenuPosition = {
  menuPositionId: "menu",
  customerId: "customer",
  customerDisplayName: "Name",
  sourceRow: 2,
  position: 1,
  displayGroup: 3,
  assignments: {
    monday: { planningDay: "monday", dishName: "Missing Dish", recipeSourceKey: null },
    tuesday: null,
    wednesday: null,
    thursday: null,
    friday: null,
    saturday: null,
    sunday: null,
    nextMonday: { planningDay: "nextMonday", dishName: "Known", recipeSourceKey: "known" },
  },
};
describe("Menu Assignments projection", () => {
  it("projects ordered fields, readonly identity labels, and missing Recipe warnings", () => {
    const vm = projectMenuAssignments([createRecordEdit({ position, warnings: [] })]);
    expect(vm.headings).toHaveLength(11);
    expect(vm.rows[0]?.cells[0]).toMatchObject({
      key: "displayGroup",
      value: "3",
      required: true,
      kind: "integer",
    });
    expect(vm.rows[0]?.cells[1]).toMatchObject({
      key: "monday",
      value: "Missing Dish",
      warning: "Recipe",
    });
    expect(vm.rows[0]?.cells[2]).toMatchObject({ value: "", warning: null });
    expect(vm.rows[0]?.cells[8]).toMatchObject({ key: "nextMonday", warning: null });
  });
  it("projects empty views", () => {
    expect(projectMenuAssignments([], "failed")).toMatchObject({ rows: [], phase: "failed" });
  });
});
