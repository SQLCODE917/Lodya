import { buildRecipeSeed, listRecipeCatalog, type RecipeCatalogPort } from "@lodya/core";
import { describe, expect, it } from "vitest";

import {
  INITIAL_RECIPE_CATALOG_STATE,
  projectRecipeCatalog,
  reduceRecipeCatalog,
  renderRecipeCatalog,
  startRecipeCatalog,
} from "./recipe-catalog-ui.js";

function sourceRows() {
  return [
    {
      sourceRow: 2,
      chineseDishName: "粥",
      rawIngredient: "米",
      rawAmount: "1 cup",
      cookedIngredient: null,
      cookedAmount: null,
      chineseNote: null,
      englishDishName: "Congee",
      englishRawIngredient: "Rice",
      englishAmount: "1 cup",
      englishNote: null,
    },
  ] as const;
}

async function catalog() {
  const recipes = buildRecipeSeed(sourceRows()).seed.recipes;
  const port: RecipeCatalogPort = {
    list: () => recipes,
    find: () => null,
    replace: () => undefined,
  };
  return listRecipeCatalog(port);
}

function firstRecipe(snapshot: Awaited<ReturnType<typeof catalog>>) {
  const value = snapshot.recipes[0];
  if (value === undefined) throw new Error("Expected one Recipe fixture.");
  return value;
}

describe("Recipe Catalog controller", () => {
  it("starts with one load effect and selects a Recipe", async () => {
    expect(startRecipeCatalog()).toEqual({
      state: INITIAL_RECIPE_CATALOG_STATE,
      effects: [{ type: "load" }],
    });
    const loaded = reduceRecipeCatalog(INITIAL_RECIPE_CATALOG_STATE, {
      type: "loaded",
      catalog: await catalog(),
    });
    const selected = reduceRecipeCatalog(loaded.state, {
      type: "selected",
      recipeKey: "zh:粥",
    });
    expect(selected.state.draft?.englishName).toBe("Congee");
  });

  it("owns unsaved Recipe and Component edits before emitting one save effect", async () => {
    const loaded = reduceRecipeCatalog(INITIAL_RECIPE_CATALOG_STATE, {
      type: "loaded",
      catalog: await catalog(),
    });
    let state = reduceRecipeCatalog(loaded.state, {
      type: "selected",
      recipeKey: "zh:粥",
    }).state;
    state = reduceRecipeCatalog(state, {
      type: "recipeNameChanged",
      field: "englishName",
      value: "Rice Congee",
    }).state;
    state = reduceRecipeCatalog(state, {
      type: "componentChanged",
      sourceRow: 2,
      field: "englishNote",
      value: "Keep warm",
    }).state;

    const saving = reduceRecipeCatalog(state, { type: "saveRequested" });

    expect(saving.effects).toMatchObject([
      {
        type: "save",
        recipe: {
          englishName: "Rice Congee",
          components: [{ englishNote: "Keep warm" }],
        },
      },
    ]);
    expect(saving.state.phase).toBe("saving");
  });

  it("projects saved, validation, not-found, and network outcomes", async () => {
    const snapshot = await catalog();
    const base = reduceRecipeCatalog(
      reduceRecipeCatalog(INITIAL_RECIPE_CATALOG_STATE, {
        type: "loaded",
        catalog: snapshot,
      }).state,
      { type: "selected", recipeKey: "zh:粥" },
    ).state;
    const stored = { ...firstRecipe(snapshot), englishName: "Rice Congee" };
    expect(
      reduceRecipeCatalog(base, {
        type: "saveCompleted",
        result: { outcome: "updated", recipe: stored, warnings: [] },
      }).state.message,
    ).toBe("Recipe saved.");
    expect(
      reduceRecipeCatalog(base, {
        type: "saveCompleted",
        result: {
          outcome: "invalid",
          diagnostics: [
            { code: "RECIPE_NAME_REQUIRED", field: "recipeName", message: "Name required." },
          ],
        },
      }).state.message,
    ).toBe("Name required.");
    expect(
      reduceRecipeCatalog(base, {
        type: "saveCompleted",
        result: { outcome: "not_found", recipeKey: "zh:粥" },
      }).state.message,
    ).toContain("no longer exists");
    expect(reduceRecipeCatalog(base, { type: "saveFailed" }).state.message).toBe(
      "Unable to save Recipe.",
    );
    expect(reduceRecipeCatalog(base, { type: "loadFailed" }).state.phase).toBe("failed");
  });

  it("ignores edits and saves without a selected Recipe", () => {
    expect(
      reduceRecipeCatalog(INITIAL_RECIPE_CATALOG_STATE, {
        type: "recipeNameChanged",
        field: "englishName",
        value: "Ignored",
      }),
    ).toEqual({ state: INITIAL_RECIPE_CATALOG_STATE, effects: [] });
    expect(
      reduceRecipeCatalog(INITIAL_RECIPE_CATALOG_STATE, {
        type: "componentChanged",
        sourceRow: 2,
        field: "englishNote",
        value: "Ignored",
      }),
    ).toEqual({ state: INITIAL_RECIPE_CATALOG_STATE, effects: [] });
    expect(reduceRecipeCatalog(INITIAL_RECIPE_CATALOG_STATE, { type: "saveRequested" })).toEqual({
      state: INITIAL_RECIPE_CATALOG_STATE,
      effects: [],
    });
  });

  it("preserves other Components and replaces only the saved Recipe warnings", async () => {
    const snapshot = await catalog();
    let state = reduceRecipeCatalog(INITIAL_RECIPE_CATALOG_STATE, {
      type: "loaded",
      catalog: {
        ...snapshot,
        warnings: [{ code: "MISSING_ENGLISH_NAME", recipeKey: "other", message: "Other warning" }],
      },
    }).state;
    state = reduceRecipeCatalog(state, { type: "selected", recipeKey: "zh:粥" }).state;
    const unchanged = state.draft?.components[0];
    state = reduceRecipeCatalog(state, {
      type: "componentChanged",
      sourceRow: 999,
      field: "englishNote",
      value: "Ignored",
    }).state;
    expect(state.draft?.components[0]).toBe(unchanged);

    if (state.draft === null) throw new Error("Expected a selected Recipe.");
    const saved = reduceRecipeCatalog(state, {
      type: "saveCompleted",
      result: {
        outcome: "updated",
        recipe: state.draft,
        warnings: [{ code: "MISSING_CHINESE_NAME", recipeKey: "zh:粥", message: "New warning" }],
      },
    }).state;
    expect(saved.catalog?.warnings.map(({ message }) => message)).toEqual([
      "Other warning",
      "New warning",
    ]);
  });
});

describe("Recipe Catalog view", () => {
  it("renders semantic tables, a native form, labels, and escaped Workbook values", async () => {
    const snapshot = await catalog();
    const state = reduceRecipeCatalog(
      reduceRecipeCatalog(INITIAL_RECIPE_CATALOG_STATE, {
        type: "loaded",
        catalog: snapshot,
      }).state,
      { type: "selected", recipeKey: "zh:粥" },
    ).state;
    const html = renderRecipeCatalog(projectRecipeCatalog(state));

    expect(html).toContain("<table>");
    expect(html).toContain("<caption>Recipes in Workbook source order</caption>");
    expect(html).toContain("<form data-recipe-form>");
    expect(html).toContain("<label>Chinese name");
    expect(html).toContain('aria-label="English note row 2"');
    expect(html).toContain('type="submit">Save Recipe</button>');
    expect(renderRecipeCatalog({ ...projectRecipeCatalog(state), message: "<unsafe>" })).toContain(
      "&lt;unsafe&gt;",
    );
  });

  it("renders distinct loading and Empty States without an edit form", () => {
    const view = projectRecipeCatalog(INITIAL_RECIPE_CATALOG_STATE);
    expect(view.rows).toEqual([]);
    expect(renderRecipeCatalog(view)).toContain("Loading Recipes");
    expect(renderRecipeCatalog({ ...view, phase: "ready" })).toContain(
      'role="status" data-empty-state',
    );
    expect(renderRecipeCatalog({ ...view, phase: "failed" })).toContain('role="alert"');
  });
});
