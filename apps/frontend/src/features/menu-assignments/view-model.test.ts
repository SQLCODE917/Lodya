import type { MenuPosition } from "@lodya/core";
import { describe, expect, it } from "vitest";

import { projectMenuAssignments } from "./view-model.js";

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

describe("Menu Assignments View Model", () => {
  it("projects every Planning Day and missing Recipe relationship", () => {
    const viewModel = projectMenuAssignments({
      menuPositions: [POSITION],
      warnings: [],
      phase: "ready",
      message: null,
    });
    expect(viewModel.headings).toContain("Next Monday");
    expect(viewModel.rows[0]).toMatchObject({
      position: "1",
      displayGroup: "3",
      assignments: expect.arrayContaining([
        expect.objectContaining({ day: "monday", dishName: "Known", missingRecipe: false }),
        expect.objectContaining({ day: "friday", dishName: "Missing", missingRecipe: true }),
      ]),
    });
  });
});
