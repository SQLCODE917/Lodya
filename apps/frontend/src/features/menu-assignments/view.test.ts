import { describe, expect, it } from "vitest";

import { renderMenuAssignments } from "./view.js";
import type { MenuAssignmentsViewModel } from "./view-model.js";

const READY: MenuAssignmentsViewModel = {
  phase: "ready",
  message: "",
  headings: ["Customer", "Position", "Display Group", "Monday", "Next Monday", "Action"],
  rows: [
    {
      menuPositionId: "menu-position:2",
      customerDisplayName: "Customer <One>",
      position: "1",
      displayGroup: "3",
      assignments: [
        { day: "monday", label: "Monday", dishName: "Known", missingRecipe: false },
        { day: "nextMonday", label: "Next Monday", dishName: "Missing", missingRecipe: true },
      ],
    },
  ],
};

describe("Menu Assignments Renderer", () => {
  it("renders a semantic form table with warnings and native controls", () => {
    const html = renderMenuAssignments(READY);
    expect(html).toContain("<caption>Menu Assignments by Customer and Planning Day</caption>");
    expect(html).toContain("Customer &lt;One&gt;");
    expect(html).toContain("Next Monday");
    expect(html).toContain("Missing Recipe");
    expect(html).toContain('type="number" min="1" step="1"');
    expect(html).toContain("<form");
  });

  it("renders loading, Empty, and escaped failure states", () => {
    expect(renderMenuAssignments({ ...READY, phase: "loading" })).toContain("Loading");
    expect(renderMenuAssignments({ ...READY, rows: [] })).toContain(
      'role="status" data-empty-state',
    );
    expect(renderMenuAssignments({ ...READY, phase: "failed", message: "<Failed>" })).toContain(
      "&lt;Failed&gt;",
    );
  });
});
