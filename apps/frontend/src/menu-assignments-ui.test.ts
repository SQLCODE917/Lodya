import {
  buildCustomerSeed,
  buildMenuPositionSeed,
  buildRecipeSeed,
  type CustomerDays,
  type MenuPositionSourceRow,
  type RecipeSeedSourceRow,
} from "@lodya/core";
import { describe, expect, it } from "vitest";

import {
  INITIAL_MENU_ASSIGNMENTS_STATE,
  reduceMenuAssignments,
  renderMenuAssignments,
} from "./menu-assignments-ui.js";

const days: CustomerDays = {
  monday: null,
  tuesday: null,
  wednesday: null,
  thursday: null,
  friday: null,
  saturday: null,
  sunday: null,
  nextMonday: null,
};
const blankDishes: MenuPositionSourceRow["dishes"] = {
  monday: null,
  tuesday: null,
  wednesday: null,
  thursday: null,
  friday: null,
  saturday: null,
  sunday: null,
  nextMonday: null,
};
const recipe: RecipeSeedSourceRow = {
  sourceRow: 2,
  chineseDishName: "Known",
  rawIngredient: null,
  rawAmount: null,
  cookedIngredient: null,
  cookedAmount: null,
  chineseNote: null,
  englishDishName: "Known",
  englishRawIngredient: null,
  englishAmount: null,
  englishNote: null,
};
const row: MenuPositionSourceRow = {
  sourceRow: 2,
  customerDisplayName: "Customer <One>",
  displayGroup: 3,
  dishes: { ...blankDishes, monday: "Known", friday: "Missing" },
};
const seeded = buildMenuPositionSeed(
  [row],
  buildCustomerSeed([{ sourceRow: 2, displayName: row.customerDisplayName, days }]),
  buildRecipeSeed([recipe]).seed.recipes,
);
const position = seeded.menuPositions[0];
if (position === undefined) throw new Error("Expected a Menu Position fixture.");

describe("Menu Assignments UI", () => {
  it("renders one semantic table with every Planning Day and missing Recipe warnings", () => {
    const html = renderMenuAssignments({
      menuPositions: [position],
      warnings: seeded.diagnostics,
      phase: "ready",
      message: null,
    });
    expect(html).toContain("<caption>Menu Assignments by Customer and Planning Day</caption>");
    expect(html).toContain("Customer &lt;One&gt;");
    expect(html).toContain("Next Monday");
    expect(html).toContain("Missing Recipe");
    expect(html).toContain('type="number" min="1" step="1"');
    expect(html).toContain("<form");
  });

  it("captures empty and nonempty dish edits and emits one complete Menu Position", () => {
    let transition = reduceMenuAssignments(INITIAL_MENU_ASSIGNMENTS_STATE, {
      type: "loaded",
      menuPositions: [position],
      warnings: seeded.diagnostics,
    });
    transition = reduceMenuAssignments(transition.state, {
      type: "dishChanged",
      menuPositionId: position.menuPositionId,
      day: "monday",
      value: "",
    });
    transition = reduceMenuAssignments(transition.state, {
      type: "dishChanged",
      menuPositionId: position.menuPositionId,
      day: "tuesday",
      value: "New Dish",
    });
    transition = reduceMenuAssignments(transition.state, {
      type: "displayGroupChanged",
      menuPositionId: position.menuPositionId,
      value: "4",
    });
    transition = reduceMenuAssignments(transition.state, {
      type: "saveRequested",
      menuPositionId: position.menuPositionId,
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

  it("renders load failures and all save outcomes", () => {
    const ready = reduceMenuAssignments(INITIAL_MENU_ASSIGNMENTS_STATE, {
      type: "loaded",
      menuPositions: [position],
      warnings: [],
    }).state;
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
        result: { outcome: "not_found", menuPositionId: position.menuPositionId },
      }).state.message,
    ).toContain("no longer exists");
    expect(
      reduceMenuAssignments(ready, {
        type: "saveCompleted",
        result: { outcome: "updated", menuPosition: position, warnings: seeded.diagnostics },
      }).state.message,
    ).toContain("missing Recipe warning");
    expect(
      reduceMenuAssignments(ready, { type: "saveRequested", menuPositionId: "missing" }),
    ).toEqual({ state: ready, effects: [] });
    expect(renderMenuAssignments(INITIAL_MENU_ASSIGNMENTS_STATE)).toContain("Loading");
    expect(renderMenuAssignments(reduceMenuAssignments(ready, { type: "failed" }).state)).toContain(
      'role="alert"',
    );
  });
});
