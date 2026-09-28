import { describe, expect, it } from "vitest";

import { renderProductionList } from "./view.js";
import type { ProductionListViewModel } from "./view-model.js";

const ROW: ProductionListViewModel["rows"][number] = {
  displayGroup: "1",
  dishName: "Known <Dish>",
  englishName: "Known & Good",
  quantity: "1",
  chinesePreparation: "准备",
  englishPreparation: "Prepare",
  warnings: ["The dish has no exact Recipe relationship."],
};

const READY: ProductionListViewModel = {
  phase: "ready",
  empty: false,
  caption: "Monday Production List",
  options: [{ value: "monday", label: "Monday", selected: true }],
  rows: [ROW],
};

describe("Production List Renderer", () => {
  it("renders a selector, semantic grouped table, and warnings", () => {
    const html = renderProductionList(READY);
    expect(html).toContain('<select id="production-list-day"');
    expect(html).toContain("<caption>Monday Production List</caption>");
    expect(html).toContain("Known &lt;Dish&gt;");
    expect(html).toContain("Known &amp; Good");
    expect(html).toContain("The dish has no exact Recipe relationship.");
  });

  it("renders rows without warnings and all page states", () => {
    expect(renderProductionList({ ...READY, rows: [{ ...ROW, warnings: [] }] })).not.toContain(
      "data-diagnostics",
    );
    expect(renderProductionList({ ...READY, phase: "loading" })).toContain("Loading");
    expect(renderProductionList({ ...READY, phase: "failed" })).toContain('role="alert"');
    expect(renderProductionList({ ...READY, empty: true, rows: [] })).toContain(
      'role="status" data-empty-state',
    );
  });
});
