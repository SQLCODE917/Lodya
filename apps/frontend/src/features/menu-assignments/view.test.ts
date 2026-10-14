import { describe, expect, it } from "vitest";
import { renderMenuAssignments } from "./view.js";
import type { MenuAssignmentsViewModel } from "./view-model.js";
const vm: MenuAssignmentsViewModel = {
  phase: "ready",
  headings: ["Customer", "Position", "Display Group"],
  rows: [
    {
      recordKey: "menu",
      customerDisplayName: "<Name>",
      position: "1",
      cells: [
        {
          recordKey: "menu",
          key: "displayGroup",
          label: "Display Group",
          value: "3",
          kind: "integer",
          required: true,
        },
      ],
    },
  ],
};
describe("Menu Assignments Renderer", () => {
  it("renders read-only identity and editable fields without a Save action", () => {
    const html = renderMenuAssignments(vm);
    expect(html).toContain("Menu Assignments by Customer and Planning Day");
    expect(html).toContain('<th scope="row" data-customer-label>&lt;Name&gt;</th>');
    expect(html).toContain("data-edit-cell");
    expect(html).not.toContain('type="submit"');
    expect(html).not.toContain("Action");
  });
  it("renders loading, failed, and empty states", () => {
    expect(renderMenuAssignments({ ...vm, phase: "loading" })).toContain("Loading");
    expect(renderMenuAssignments({ ...vm, phase: "failed" })).toContain('role="alert"');
    expect(renderMenuAssignments({ ...vm, rows: [] })).toContain("data-empty-state");
  });
});
