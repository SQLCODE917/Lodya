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
  status: "warning",
  warnings: {
    missingRecipe: true,
    missingChineseName: true,
    missingEnglishName: true,
  },
};

const READY: ProductionListViewModel = {
  phase: "ready",
  empty: false,
  caption: "Monday Production List",
  options: [{ value: "monday", label: "Monday", selected: true }],
  rows: [ROW],
};

describe("Production List Renderer", () => {
  it("renders a selector, semantic grouped table, and cell-local warnings", () => {
    const html = renderProductionList(READY);
    expect(html).toContain('<select id="production-list-day"');
    expect(html).toContain("<caption>Monday Production List</caption>");
    expect(html).not.toContain('<th scope="col">Warnings</th>');
    expect(html).toContain('<tr data-status="warning">');
    expect(html).toContain("Known &lt;Dish&gt;");
    expect(html).toContain("<span data-warning-marker>Missing</span> Recipe");
    expect(html).toContain("<span data-warning-marker>Missing</span> Chinese name");
    expect(html).toContain("<span data-warning-marker>Missing</span> English name");
    expect(html.match(/data-warning-marker/g)).toHaveLength(3);
    expect(html).not.toContain("The dish has no exact Recipe relationship.");
  });

  it("renders rows without warnings and all page states", () => {
    const readyHtml = renderProductionList({
      ...READY,
      rows: [
        {
          ...ROW,
          status: "ready",
          warnings: {
            missingRecipe: false,
            missingChineseName: false,
            missingEnglishName: false,
          },
        },
      ],
    });
    expect(readyHtml).toContain('<tr data-status="ready">');
    expect(readyHtml).toContain("Known &amp; Good");
    expect(readyHtml).not.toContain("data-warning-marker");
    expect(renderProductionList({ ...READY, phase: "loading" })).toContain("Loading");
    expect(renderProductionList({ ...READY, phase: "failed" })).toContain('role="alert"');
    expect(renderProductionList({ ...READY, empty: true, rows: [] })).toContain(
      'role="status" data-empty-state',
    );
  });
});
