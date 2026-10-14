import { describe, expect, it } from "vitest";

import { renderRecipeCatalog } from "./view.js";
import type { RecipeCatalogViewModel } from "./view-model.js";

const VALUES = {
  chineseDishName: "粥",
  rawIngredient: "米",
  rawAmount: "1 cup",
  cookedIngredient: "Cooked rice",
  cookedAmount: "2 cups",
  chineseNote: "中文注释",
  englishDishName: "Congee",
  englishRawIngredient: "Rice",
  englishAmount: "1 cup",
  englishNote: "Keep <warm>",
};

const READY: RecipeCatalogViewModel = {
  rows: [
    {
      recipeKey: "zh:粥",
      chineseName: "粥",
      englishName: "Congee",
      components: [VALUES],
      status: "warning",
      warnings: {
        chineseName: false,
        englishName: true,
      },
    },
  ],
  draft: {
    chineseName: "粥",
    englishName: "Congee",
    components: [
      {
        sourceRow: "2",
        number: "1",
        values: VALUES,
      },
    ],
  },
  phase: "ready",
  message: "<Saved>",
};

describe("Recipe Catalog Renderer", () => {
  it("renders semantic tables, a native form, labels, and escaped values", () => {
    const html = renderRecipeCatalog(READY);
    expect(html).toContain("<caption>Recipes</caption>");
    expect(html).not.toContain("Source row");
    expect(html).not.toContain('<th scope="col">Components</th>');
    expect(html).toContain("<legend>Edit Recipe: Congee</legend>");
    const catalog = html.split("<form data-recipe-form>")[0];
    expect(catalog?.match(/<th scope="col">(.*?)<\/th>/g)).toEqual(
      [
        "Chinese Name",
        "Raw ingredient",
        "Amount/portion",
        "Cooked ingredient",
        "Amount/portion",
        "Note",
        "English Dish Name",
        "English Raw Ingredient",
        "English Amount/portion",
        "Note",
        "Action",
      ].map((heading) => `<th scope="col">${heading}</th>`),
    );
    expect(catalog).toContain("Cooked rice");
    expect(catalog).toContain("2 cups");
    expect(catalog).toContain("中文注释");
    expect(catalog).toContain("Keep &lt;warm&gt;");
    expect(html).not.toContain('<th scope="col">Status</th>');
    expect(html).toContain('<tr data-status="warning">');
    expect(html).toContain("<span data-warning-marker>Missing</span> English name");
    expect(html).not.toContain("popover");
    expect(html).not.toContain("data-recipe-warning-trigger");
    expect(html).toContain("<form data-recipe-form>");
    expect(html).toContain("<label>Chinese name");
    expect(html).toContain('aria-label="English note ingredient 1"');
    expect(html).toContain('type="submit">Save Recipe</button>');
    expect(html).toContain('aria-label="Edit Congee">Edit</button>');
    expect(html).not.toContain(">Edit Congee</button>");
    expect(html).not.toContain("Recipe warnings");
    expect(html).toContain("Keep &lt;warm&gt;");
    expect(html).toContain("&lt;Saved&gt;");
    expect(renderRecipeCatalog({ ...READY, phase: "saving" })).toContain("<fieldset disabled>");
  });

  it("renders multiple ingredient rows with one Edit action per Recipe", () => {
    const row = READY.rows[0];
    if (row === undefined) throw new Error("Expected a Recipe row fixture.");
    const html = renderRecipeCatalog({
      ...READY,
      draft: null,
      rows: [{ ...row, components: [VALUES, { ...VALUES, rawIngredient: "Second ingredient" }] }],
    });
    expect(html.match(/<tr data-status/g)).toHaveLength(2);
    expect(html.match(/data-recipe-key=/g)).toHaveLength(1);
    expect(html).toContain("Second ingredient");
  });

  it("keeps a Recipe without ingredients visible and editable", () => {
    const row = READY.rows[0];
    if (row === undefined) throw new Error("Expected a Recipe row fixture.");
    const html = renderRecipeCatalog({
      ...READY,
      draft: null,
      rows: [{ ...row, components: [] }],
    });
    expect(html.match(/<tr data-status/g)).toHaveLength(1);
    expect(html).toContain("粥");
    expect(html).toContain('aria-label="Edit Congee">Edit</button>');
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
    expect(html).not.toContain("data-warning-marker");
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
