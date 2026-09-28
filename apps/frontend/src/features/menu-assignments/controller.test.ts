import type { MenuPosition } from "@lodya/core";
import { describe, expect, it } from "vitest";

import { INITIAL_MENU_ASSIGNMENTS_STATE, reduceMenuAssignments } from "./controller.js";

const POSITION: MenuPosition = {
  menuPositionId: "menu-position:2",
  sourceRow: 2,
  customerId: "customer:2",
  customerDisplayName: "Customer One",
  position: 1,
  displayGroup: 3,
  assignments: {
    monday: { planningDay: "monday", dishName: "Known", recipeSourceKey: "zh:Known" },
    tuesday: null,
    wednesday: null,
    thursday: null,
    friday: { planningDay: "friday", dishName: "Missing", recipeSourceKey: null },
    saturday: null,
    sunday: null,
    nextMonday: null,
  },
};

function readyState() {
  return reduceMenuAssignments(INITIAL_MENU_ASSIGNMENTS_STATE, {
    type: "loaded",
    menuPositions: [POSITION],
    warnings: [],
  }).state;
}

describe("Menu Assignments controller", () => {
  it("owns dish and Display Group edits before one save Effect", () => {
    let transition = reduceMenuAssignments(INITIAL_MENU_ASSIGNMENTS_STATE, {
      type: "loaded",
      menuPositions: [POSITION],
      warnings: [],
    });
    transition = reduceMenuAssignments(transition.state, {
      type: "dishChanged",
      menuPositionId: POSITION.menuPositionId,
      day: "monday",
      value: "",
    });
    transition = reduceMenuAssignments(transition.state, {
      type: "dishChanged",
      menuPositionId: POSITION.menuPositionId,
      day: "tuesday",
      value: "New Dish",
    });
    transition = reduceMenuAssignments(transition.state, {
      type: "displayGroupChanged",
      menuPositionId: POSITION.menuPositionId,
      value: "4",
    });
    transition = reduceMenuAssignments(transition.state, {
      type: "saveRequested",
      menuPositionId: POSITION.menuPositionId,
    });
    expect(transition.effects).toEqual([
      {
        type: "save",
        menuPosition: expect.objectContaining({
          displayGroup: 4,
          assignments: expect.objectContaining({
            monday: null,
            tuesday: { planningDay: "tuesday", dishName: "New Dish", recipeSourceKey: null },
          }),
        }),
      },
    ]);
  });

  it("records invalid, missing, saved, and failed outcomes", () => {
    const ready = readyState();
    expect(
      reduceMenuAssignments(ready, {
        type: "saveCompleted",
        result: {
          outcome: "invalid",
          diagnostics: [
            {
              severity: "error",
              code: "DISPLAY_GROUP_INVALID",
              sheet: "Input",
              cell: "J2",
              message: "Bad group.",
            },
          ],
        },
      }).state.message,
    ).toBe("Bad group.");
    expect(
      reduceMenuAssignments(ready, {
        type: "saveCompleted",
        result: { outcome: "not_found", menuPositionId: POSITION.menuPositionId },
      }).state.message,
    ).toContain("no longer exists");
    expect(
      reduceMenuAssignments(ready, {
        type: "saveCompleted",
        result: { outcome: "updated", menuPosition: POSITION, warnings: [] },
      }).state.message,
    ).toBe("Menu Position saved.");
    expect(
      reduceMenuAssignments(ready, {
        type: "saveCompleted",
        result: {
          outcome: "updated",
          menuPosition: POSITION,
          warnings: [
            {
              severity: "warning",
              code: "MISSING_RECIPE",
              sheet: "Input",
              cell: "E2",
              message: "Missing Recipe.",
            },
          ],
        },
      }).state.message,
    ).toContain("missing Recipe warning");
    expect(reduceMenuAssignments(ready, { type: "failed" }).state.phase).toBe("failed");
    expect(
      reduceMenuAssignments(ready, { type: "saveRequested", menuPositionId: "missing" }),
    ).toEqual({ state: ready, effects: [] });
  });
});
