import { expect, test } from "@playwright/test";

import {
  LIST_RECIPES_CONTRACT,
  UPDATE_RECIPE_CONTRACT,
  buildRecipeSeed,
  recipeWarnings,
} from "../../../../packages/core/dist/index.js";

function workbookSeedRows() {
  return [
    {
      sourceRow: 2,
      chineseDishName: null,
      rawIngredient: "Rice",
      rawAmount: "1 cup",
      cookedIngredient: "Cooked rice",
      cookedAmount: "2 cups",
      chineseNote: null,
      englishDishName: "Morning Congee",
      englishRawIngredient: "Rice",
      englishAmount: "1 cup",
      englishNote: null,
    },
    {
      sourceRow: 47,
      chineseDishName: null,
      rawIngredient: "Water",
      rawAmount: "3 cups",
      cookedIngredient: null,
      cookedAmount: null,
      chineseNote: "慢煮",
      englishDishName: "Morning Congee",
      englishRawIngredient: "Water",
      englishAmount: "3 cups",
      englishNote: "Simmer gently",
    },
  ];
}

test("edits a Workbook-seeded Recipe through semantic tables and an explicit save", async ({
  page,
}) => {
  const recipes = buildRecipeSeed(workbookSeedRows()).seed.recipes;
  const snapshot = { recipes, warnings: recipes.flatMap(recipeWarnings) };
  const listResponse = LIST_RECIPES_CONTRACT.encodeResponse(snapshot);
  let updatedRecipe: (typeof recipes)[number] | undefined;

  await page.route(`**${LIST_RECIPES_CONTRACT.path}`, async (route) => {
    await route.fulfill({
      status: listResponse.status,
      headers: listResponse.headers,
      body: listResponse.body,
    });
  });
  await page.route(`**${UPDATE_RECIPE_CONTRACT.path}`, async (route) => {
    const parsed = UPDATE_RECIPE_CONTRACT.parseRequest({
      method: route.request().method(),
      path: new URL(route.request().url()).pathname,
      headers: route.request().headers(),
      body: route.request().postData() ?? "",
    });
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    updatedRecipe = parsed.value.record;
    const response = UPDATE_RECIPE_CONTRACT.encodeResponse({
      outcome: "completed",
      sequence: JSON.parse(route.request().postData() ?? "{}").sequence,
      result: {
        outcome: "updated",
        recipe: parsed.value.record,
        warnings: recipeWarnings(parsed.value.record),
      },
    });
    await route.fulfill({
      status: response.status,
      headers: response.headers,
      body: response.body,
    });
  });

  await page.goto("/#recipes");

  const recipeTable = page.getByRole("table", { name: "Recipes", exact: true });
  await expect(recipeTable).toBeVisible();
  await expect(recipeTable.getByRole("row")).toHaveCount(3);
  await expect(recipeTable.getByRole("columnheader")).toHaveText([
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
  ]);
  await expect(recipeTable.getByRole("row").nth(2)).toContainText("Water");
  await expect(recipeTable.getByRole("row").nth(2)).toContainText("Simmer gently");
  await expect(recipeTable.getByRole("button")).toHaveCount(1);
  const recipeRow = recipeTable.getByRole("row").nth(1);
  await expect(recipeRow).toHaveAttribute("data-status", "warning");
  await expect(recipeRow.getByText("Missing Chinese name", { exact: true })).toBeVisible();
  await expect(recipeRow.locator("[data-warning-marker]")).toHaveText("Missing");
  await expect(recipeRow.locator("[popover], [data-recipe-warning-trigger]")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Recipe warnings" })).toHaveCount(0);
  const editButton = page.getByRole("button", { name: "Edit Morning Congee" });
  await expect(editButton).toHaveText("Edit");
  await editButton.click();
  const editor = page.getByRole("table", { name: "Recipe ingredients and instructions" });
  await expect(editor).toBeVisible();
  await expect(editor.getByRole("columnheader", { name: "Source row" })).toHaveCount(0);

  await page.getByLabel("Chinese name").fill("早餐粥");
  await page.getByLabel("English note ingredient 1").fill("Keep warm");
  await page.getByLabel("Raw amount/portion ingredient 2", { exact: true }).fill("4 cups");
  await page.getByRole("button", { name: "Save Recipe" }).click();

  await expect(page.locator("[data-recipe-message]")).toHaveText("Recipe saved.");
  await expect(recipeTable.getByRole("row").nth(1)).toHaveAttribute("data-status", "ready");
  await expect(recipeTable.getByRole("row").nth(1)).toContainText("早餐粥");
  await expect(recipeTable.locator("[data-warning-marker]")).toHaveCount(0);
  expect(updatedRecipe?.chineseName).toBe("早餐粥");
  expect(updatedRecipe?.components[0]?.englishNote).toBe("Keep warm");
  expect(updatedRecipe?.components[1]?.sourceRow).toBe(47);
  expect(updatedRecipe?.components[1]?.rawAmount).toBe("4 cups");
  await expect(recipeTable.getByRole("row").nth(2)).toContainText("4 cups");
});

test("shows Core validation without discarding unsaved Recipe values", async ({ page }) => {
  const recipes = buildRecipeSeed(workbookSeedRows()).seed.recipes;
  const listResponse = LIST_RECIPES_CONTRACT.encodeResponse({
    recipes,
    warnings: recipes.flatMap(recipeWarnings),
  });
  await page.route(`**${LIST_RECIPES_CONTRACT.path}`, (route) =>
    route.fulfill({
      status: listResponse.status,
      headers: listResponse.headers,
      body: listResponse.body,
    }),
  );
  await page.route(`**${UPDATE_RECIPE_CONTRACT.path}`, async (route) => {
    const response = UPDATE_RECIPE_CONTRACT.encodeResponse({
      outcome: "completed",
      sequence: JSON.parse(route.request().postData() ?? "{}").sequence,
      result: {
        outcome: "invalid",
        diagnostics: [
          {
            code: "RECIPE_NAME_REQUIRED",
            field: "recipeName",
            message: "A Recipe must contain a Chinese or English name.",
          },
        ],
      },
    });
    await route.fulfill({
      status: response.status,
      headers: response.headers,
      body: response.body,
    });
  });

  await page.goto("/#recipes");
  await page.getByRole("button", { name: "Edit Morning Congee" }).click();
  await page.getByLabel("English name").fill("");
  await page.getByRole("button", { name: "Save Recipe" }).click();

  await expect(page.locator("[data-recipe-message]")).toHaveText(
    "A Recipe must contain a Chinese or English name.",
  );
  await expect(page.getByLabel("English name")).toHaveValue("");
});
