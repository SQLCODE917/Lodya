import { describe, expect, it } from "vitest";

import {
  LIST_RECIPES_CONTRACT,
  UPDATE_RECIPE_CONTRACT,
  isRecipe,
  isRecipeComponent,
  listRecipeCatalog,
  recipeWarnings,
  updateRecipeCatalog,
  editRecipeCell,
  type RecipeCatalogPort,
} from "./recipe-catalog.js";
import type { Recipe } from "./recipe-seed.js";

function firstComponent(value: Recipe = recipe()) {
  const component = value.components[0];
  if (component === undefined) throw new Error("Expected one Recipe Component fixture.");
  return component;
}

function recipe(overrides: Partial<Recipe> = {}): Recipe {
  return {
    sourceKey: "zh:粥",
    chineseName: "粥",
    englishName: "Congee",
    firstSourceRow: 2,
    components: [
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
    ],
    ...overrides,
  };
}

class FakePort implements RecipeCatalogPort {
  records: Recipe[];
  replacements: Recipe[] = [];

  constructor(records: Recipe[]) {
    this.records = records;
  }

  list(): readonly Recipe[] {
    return this.records;
  }

  find(recipeKey: string): Recipe | null {
    return this.records.find(({ sourceKey }) => sourceKey === recipeKey) ?? null;
  }

  replace(value: Recipe): void {
    this.replacements.push(value);
    this.records = this.records.map((item) => (item.sourceKey === value.sourceKey ? value : item));
  }
}

describe("Recipe Catalog use cases", () => {
  it("orders Recipes and Components by Workbook Source Row and reports warnings", async () => {
    const later = recipe({
      sourceKey: "en:Soup",
      chineseName: null,
      englishName: "Soup",
      firstSourceRow: 9,
      components: [firstComponent(), { ...firstComponent(), sourceRow: 8 }],
    });
    const port = new FakePort([later, recipe()]);

    const result = await listRecipeCatalog(port);

    expect(result.recipes.map(({ sourceKey }) => sourceKey)).toEqual(["zh:粥", "en:Soup"]);
    expect(result.recipes[1]?.components.map(({ sourceRow }) => sourceRow)).toEqual([2, 8]);
    expect(result.warnings).toEqual([
      {
        code: "MISSING_CHINESE_NAME",
        recipeKey: "en:Soup",
        message: 'Recipe "Soup" has no Chinese name.',
      },
    ]);
  });

  it("normalizes empty fields and replaces one complete aggregate", async () => {
    const port = new FakePort([recipe()]);
    const candidate = recipe({
      chineseName: " ",
      englishName: "Rice Congee",
      components: [{ ...firstComponent(), englishNote: "Keep warm" }],
    });

    const result = await updateRecipeCatalog(candidate, port);

    expect(result).toMatchObject({ outcome: "updated", recipe: { chineseName: null } });
    expect(port.replacements).toHaveLength(1);
    expect(port.replacements[0]?.components[0]?.englishNote).toBe("Keep warm");
  });

  it("rejects missing names and a changed component set without writing", async () => {
    const port = new FakePort([recipe()]);

    const result = await updateRecipeCatalog(
      recipe({ chineseName: null, englishName: null, components: [] }),
      port,
    );

    expect(result).toEqual({
      outcome: "invalid",
      diagnostics: [
        {
          code: "RECIPE_NAME_REQUIRED",
          field: "recipeName",
          message: "A Recipe must contain a Chinese or English name.",
        },
        {
          code: "COMPONENT_SET_CHANGED",
          field: "components",
          message: "A Recipe edit must preserve every Recipe Component Source Row.",
        },
      ],
    });
    expect(port.replacements).toEqual([]);
  });

  it("returns not found without writing", async () => {
    const port = new FakePort([]);
    await expect(updateRecipeCatalog(recipe(), port)).resolves.toEqual({
      outcome: "not_found",
      recipeKey: "zh:粥",
    });
    expect(port.replacements).toEqual([]);
  });
});

describe("Recipe rename", () => {
  it("renames every ingredient while preserving stable identity and unrelated fields", async () => {
    const original = recipe({
      components: [firstComponent(), { ...firstComponent(), sourceRow: 47 }],
    });
    const changed = editRecipeCell(original, 47, "englishDishName", "Millet Congee");
    expect(changed.englishName).toBe("Millet Congee");
    expect(changed.components.map(({ englishDishName }) => englishDishName)).toEqual([
      "Millet Congee",
      "Millet Congee",
    ]);
    const result = await updateRecipeCatalog(
      { ...original, chineseName: "小米粥" },
      new FakePort([original]),
    );
    expect(result.outcome).toBe("updated");
    if (result.outcome !== "updated") throw new Error("Expected a rename result.");
    expect(result.recipe.sourceKey).toBe(original.sourceKey);
    expect(result.recipe.components.map(({ sourceRow }) => sourceRow)).toEqual([2, 47]);
    expect(result.recipe.components.map(({ chineseDishName }) => chineseDishName)).toEqual([
      "小米粥",
      "小米粥",
    ]);
    expect(result.recipe.components[0]?.rawIngredient).toBe("米");
  });
  it("treats one missing translation as a warning and both as a rejected save", async () => {
    const original = recipe();
    const one = editRecipeCell(original, null, "englishDishName", "");
    const port = new FakePort([original]);
    expect(await updateRecipeCatalog(one, port)).toMatchObject({
      outcome: "updated",
      warnings: [{ code: "MISSING_ENGLISH_NAME" }],
    });
    const both = editRecipeCell(one, null, "chineseDishName", "  ");
    expect(await updateRecipeCatalog(both, port)).toMatchObject({
      outcome: "invalid",
      diagnostics: [{ code: "RECIPE_NAME_REQUIRED" }],
    });
    expect(editRecipeCell(original, 2, "chineseDishName", "粥")).toBe(original);
    expect(editRecipeCell(original, 2, "rawIngredient", "米")).toBe(original);
    expect(editRecipeCell(original, 999, "rawIngredient", "water")).toBe(original);
  });
});

describe("Recipe Catalog contracts", () => {
  it("round trips list requests and responses", async () => {
    expect(LIST_RECIPES_CONTRACT.parseRequest(LIST_RECIPES_CONTRACT.encodeRequest())).toEqual({
      ok: true,
      value: undefined,
    });
    const snapshot = await listRecipeCatalog(new FakePort([recipe()]));
    expect(
      LIST_RECIPES_CONTRACT.parseResponse(LIST_RECIPES_CONTRACT.encodeResponse(snapshot)),
    ).toEqual({
      ok: true,
      value: snapshot,
    });
  });

  it("round trips update requests and each response outcome", () => {
    expect(
      UPDATE_RECIPE_CONTRACT.parseRequest(
        UPDATE_RECIPE_CONTRACT.encodeRequest({
          editSessionId: "test",
          sequence: 1,
          record: recipe(),
        }),
      ),
    ).toEqual({
      ok: true,
      value: { editSessionId: "test", sequence: 1, record: recipe() },
    });
    const results = [
      { outcome: "updated", recipe: recipe(), warnings: [] },
      { outcome: "invalid", diagnostics: [] },
      { outcome: "not_found", recipeKey: "absent" },
    ] as const;
    for (const result of results) {
      expect(
        UPDATE_RECIPE_CONTRACT.parseResponse(
          UPDATE_RECIPE_CONTRACT.encodeResponse({
            outcome: "completed",
            sequence: 1,
            result: result,
          }),
        ),
      ).toEqual({
        ok: true,
        value: { outcome: "completed", sequence: 1, result },
      });
    }
  });

  it("rejects malformed request fields, JSON, content types, and primitive values", () => {
    const encoded = UPDATE_RECIPE_CONTRACT.encodeRequest({
      editSessionId: "test",
      sequence: 1,
      record: recipe(),
    });
    expect(UPDATE_RECIPE_CONTRACT.parseRequest({ ...encoded, headers: {} })).toMatchObject({
      ok: false,
      diagnostic: { code: "INVALID_CONTENT_TYPE" },
    });
    expect(UPDATE_RECIPE_CONTRACT.parseRequest({ ...encoded, body: "{" })).toMatchObject({
      ok: false,
      diagnostic: { code: "INVALID_JSON" },
    });
    expect(
      UPDATE_RECIPE_CONTRACT.parseRequest({
        ...encoded,
        body: JSON.stringify({ ...recipe(), extra: true }),
      }),
    ).toMatchObject({
      ok: false,
      diagnostic: { code: "INVALID_REQUEST" },
    });
    expect(isRecipe({ ...recipe(), firstSourceRow: "2" })).toBe(false);
  });

  it("rejects wrong methods, paths, bodies, statuses, and response shapes", () => {
    const listRequest = LIST_RECIPES_CONTRACT.encodeRequest();
    expect(LIST_RECIPES_CONTRACT.parseRequest({ ...listRequest, method: "POST" })).toMatchObject({
      ok: false,
      diagnostic: { code: "METHOD_NOT_ALLOWED" },
    });
    expect(LIST_RECIPES_CONTRACT.parseRequest({ ...listRequest, path: "/wrong" })).toMatchObject({
      ok: false,
      diagnostic: { code: "ROUTE_NOT_FOUND" },
    });
    expect(LIST_RECIPES_CONTRACT.parseRequest({ ...listRequest, body: "x" })).toMatchObject({
      ok: false,
      diagnostic: { code: "BODY_NOT_ALLOWED" },
    });
    expect(
      LIST_RECIPES_CONTRACT.parseResponse({
        status: 200,
        headers: { "content-type": "application/json" },
        body: "{}",
      }),
    ).toMatchObject({ ok: false, diagnostic: { code: "INVALID_RESPONSE" } });
    const mismatch = UPDATE_RECIPE_CONTRACT.encodeResponse({
      outcome: "completed",
      sequence: 1,
      result: {
        outcome: "not_found",
        recipeKey: "x",
      },
    });
    expect(UPDATE_RECIPE_CONTRACT.parseResponse({ ...mismatch, status: 200 })).toMatchObject({
      ok: false,
      diagnostic: { code: "INVALID_RESPONSE" },
    });
  });

  it("rejects every malformed Recipe Component boundary class", () => {
    const component = firstComponent();
    for (const value of [
      null,
      [],
      { ...component, extra: true },
      { ...component, sourceRow: 1 },
      { ...component, sourceRow: 2.5 },
      { ...component, englishNote: 3 },
    ]) {
      expect(isRecipeComponent(value)).toBe(false);
    }
    expect(isRecipeComponent(component)).toBe(true);
  });

  it("rejects every malformed Recipe aggregate boundary class", () => {
    const valid = recipe();
    for (const value of [
      null,
      { ...valid, extra: true },
      { ...valid, sourceKey: "" },
      { ...valid, chineseName: 3 },
      { ...valid, englishName: 3 },
      { ...valid, firstSourceRow: 1 },
      { ...valid, firstSourceRow: 2.5 },
      { ...valid, components: {} },
      { ...valid, components: [{ ...valid.components[0], sourceRow: "2" }] },
    ]) {
      expect(isRecipe(value)).toBe(false);
    }
    expect(isRecipe(valid)).toBe(true);
  });

  it("reports both translation warnings for a fully unnamed boundary value", () => {
    expect(recipeWarnings(recipe({ chineseName: null, englishName: null }))).toHaveLength(2);
  });

  it("rejects invalid list content types and update request routing", () => {
    const listResponse = LIST_RECIPES_CONTRACT.encodeResponse({ recipes: [], warnings: [] });
    expect(LIST_RECIPES_CONTRACT.parseResponse({ ...listResponse, headers: {} })).toMatchObject({
      ok: false,
      diagnostic: { code: "INVALID_RESPONSE" },
    });
    const updateRequest = UPDATE_RECIPE_CONTRACT.encodeRequest({
      editSessionId: "test",
      sequence: 1,
      record: recipe(),
    });
    expect(UPDATE_RECIPE_CONTRACT.parseRequest({ ...updateRequest, path: "/wrong" })).toMatchObject(
      { ok: false, diagnostic: { code: "ROUTE_NOT_FOUND" } },
    );
    expect(UPDATE_RECIPE_CONTRACT.parseRequest({ ...updateRequest, method: "POST" })).toMatchObject(
      { ok: false, diagnostic: { code: "METHOD_NOT_ALLOWED" } },
    );
    const updateResponse = UPDATE_RECIPE_CONTRACT.encodeResponse({
      outcome: "completed",
      sequence: 1,
      result: {
        outcome: "updated",
        recipe: recipe(),
        warnings: [],
      },
    });
    expect(UPDATE_RECIPE_CONTRACT.parseResponse({ ...updateResponse, body: "{" })).toMatchObject({
      ok: false,
      diagnostic: { code: "INVALID_JSON" },
    });
  });
});
