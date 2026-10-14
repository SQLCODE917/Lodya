import { describe, expect, it } from "vitest";
import { renderRecipeCatalog } from "./view.js";
import type { RecipeCatalogViewModel } from "./view-model.js";
const READY: RecipeCatalogViewModel = {
  phase: "ready",
  headings: ["Chinese Name", "Raw ingredient", "Amount/portion"],
  rows: [
    {
      recordKey: "recipe",
      warning: true,
      cells: [
        {
          recordKey: "recipe",
          key: "2:chineseDishName",
          label: "Chinese name",
          value: "",
          warning: "Chinese name",
        },
        {
          recordKey: "recipe",
          key: "2:rawIngredient",
          label: "Raw ingredient",
          value: "米 <小米>",
        },
        { recordKey: "recipe", key: "readonly:rawAmount", label: "Amount", value: "" },
      ],
    },
  ],
};
describe("Recipe Renderer", () => {
  it("renders semantic editable cells, escaped values, inline diagnostics, and stable status", () => {
    const html = renderRecipeCatalog(READY);
    expect(html).toContain("<caption>Recipes</caption>");
    expect(html).toContain("data-edit-cell");
    expect(html).toContain("米 &lt;小米&gt;");
    expect(html).toContain("Missing</span> Chinese name");
    expect(html).toContain('role="status"');
    expect(html).toContain("data-retry-edits hidden");
    expect(html).not.toContain("Source row");
    expect(html).not.toContain(">Edit</button>");
    expect(html).not.toContain("Save Recipe");
    expect(html).not.toContain("<input");
  });
  it("renders distinct loading, failed, empty, and ready states", () => {
    expect(renderRecipeCatalog({ ...READY, phase: "loading" })).toContain("Loading");
    expect(renderRecipeCatalog({ ...READY, phase: "failed" })).toContain('role="alert"');
    expect(renderRecipeCatalog({ ...READY, rows: [] })).toContain("data-empty-state");
    expect(
      renderRecipeCatalog({
        ...READY,
        rows: [{ ...READY.rows[0], recordKey: "recipe", cells: [], warning: false }],
      }),
    ).toContain('data-status="ready"');
  });
});
