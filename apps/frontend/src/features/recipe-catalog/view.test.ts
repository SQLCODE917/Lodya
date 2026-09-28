import { describe, expect, it } from "vitest";

import { renderRecipeCatalog } from "./view.js";
import type { RecipeCatalogViewModel } from "./view-model.js";

const READY: RecipeCatalogViewModel = {
  rows: [
    {
      recipeKey: "zh:粥",
      sourceRow: "2",
      chineseName: "粥",
      englishName: "Congee",
      componentCount: "1",
      status: "warning",
      warnings: {
        chineseName: false,
        englishName: true,
      },
    },
  ],
  draft: {
    firstSourceRow: "2",
    chineseName: "粥",
    englishName: "Congee",
    components: [
      {
        sourceRow: "2",
        values: {
          chineseDishName: "粥",
          rawIngredient: "米",
          rawAmount: "1 cup",
          cookedIngredient: "",
          cookedAmount: "",
          chineseNote: "",
          englishDishName: "Congee",
          englishRawIngredient: "Rice",
          englishAmount: "1 cup",
          englishNote: "Keep <warm>",
        },
      },
    ],
  },
  phase: "ready",
  message: "<Saved>",
};

describe("Recipe Catalog Renderer", () => {
  it("renders semantic tables, a native form, labels, and escaped values", () => {
    const html = renderRecipeCatalog(READY);
    expect(html).toContain("<caption>Recipes in Workbook source order</caption>");
    expect(html).not.toContain('<th scope="col">Status</th>');
    expect(html).toContain('<tr data-status="warning">');
    expect(html).toContain("<span data-recipe-warning-marker>Missing</span> English name");
    expect(html).not.toContain("popover");
    expect(html).not.toContain("data-recipe-warning-trigger");
    expect(html).toContain("<form data-recipe-form>");
    expect(html).toContain("<label>Chinese name");
    expect(html).toContain('aria-label="English note row 2"');
    expect(html).toContain('type="submit">Save Recipe</button>');
    expect(html).toContain('aria-label="Edit Congee">Edit</button>');
    expect(html).not.toContain(">Edit Congee</button>");
    expect(html).not.toContain("Recipe warnings");
    expect(html).toContain("Keep &lt;warm&gt;");
    expect(html).toContain("&lt;Saved&gt;");
    expect(renderRecipeCatalog({ ...READY, phase: "saving" })).toContain("<fieldset disabled>");
  });

  it("renders an explicit ready state for a Recipe without warnings", () => {
    const row = READY.rows[0];
    if (row === undefined) throw new Error("Expected one Recipe row fixture.");
    const html = renderRecipeCatalog({
      ...READY,
      rows: [
        {
          ...row,
          status: "ready",
          warnings: { chineseName: false, englishName: false },
        },
      ],
    });

    expect(html).toContain('<tr data-status="ready">');
    expect(html).not.toContain("data-recipe-warning-marker");
  });

  it("renders selection guidance and distinct page states", () => {
    expect(renderRecipeCatalog({ ...READY, draft: null })).toContain("Select a Recipe");
    expect(renderRecipeCatalog({ ...READY, phase: "loading", rows: [] })).toContain(
      "Loading Recipes",
    );
    expect(renderRecipeCatalog({ ...READY, phase: "ready", rows: [] })).toContain(
      'role="status" data-empty-state',
    );
    expect(renderRecipeCatalog({ ...READY, phase: "failed", rows: [] })).toContain('role="alert"');
  });
});
