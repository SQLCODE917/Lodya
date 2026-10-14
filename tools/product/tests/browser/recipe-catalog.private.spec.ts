import { access } from "node:fs/promises";
import { resolve } from "node:path";

import { expect, test } from "@playwright/test";

import { readRecipeSheet } from "../../../../apps/backend/dist/workbook/read-recipe-sheet.js";
import {
  LIST_RECIPES_CONTRACT,
  buildRecipeSeed,
  recipeWarnings,
} from "../../../../packages/core/dist/index.js";

test("renders the private Workbook Recipe Seed without tracked scenario output", async ({
  page,
}) => {
  const workbookPath = resolve(".local/seed/lodya-workbook.xlsx");
  await access(workbookPath);
  const recipes = buildRecipeSeed(await readRecipeSheet(workbookPath)).seed.recipes;
  const warnings = recipes.flatMap(recipeWarnings);
  const warningKeys = new Set(warnings.map(({ recipeKey }) => recipeKey));
  const warningRowCount = recipes
    .filter(({ sourceKey }) => warningKeys.has(sourceKey))
    .reduce((count, { components }) => count + Math.max(1, components.length), 0);
  const response = LIST_RECIPES_CONTRACT.encodeResponse({
    recipes,
    warnings,
  });
  await page.route(`**${LIST_RECIPES_CONTRACT.path}`, (route) =>
    route.fulfill({ status: response.status, headers: response.headers, body: response.body }),
  );

  await page.goto("/#recipes");

  const table = page.getByRole("table", { name: "Recipes", exact: true });
  await expect(table.getByRole("row")).toHaveCount(1209);
  await expect(table.getByRole("columnheader", { name: "Source row" })).toHaveCount(0);
  await expect(table.getByRole("columnheader", { name: "Components", exact: true })).toHaveCount(0);
  await expect(table.getByRole("button")).toHaveCount(0);
  const fields = [
    "chineseDishName",
    "rawIngredient",
    "rawAmount",
    "cookedIngredient",
    "cookedAmount",
    "chineseNote",
    "englishDishName",
    "englishRawIngredient",
    "englishAmount",
    "englishNote",
  ] as const;
  const expected = recipes.flatMap((recipe) =>
    recipe.components.map((component) =>
      fields.map((field) => {
        if (field === "chineseDishName" && recipe.chineseName === null)
          return "Missing Chinese name";
        if (field === "englishDishName" && recipe.englishName === null)
          return "Missing English name";
        if (field === "chineseDishName") return component[field] ?? recipe.chineseName ?? "";
        if (field === "englishDishName") return component[field] ?? recipe.englishName ?? "";
        return component[field] ?? "";
      }),
    ),
  );
  const actual = await table.locator("tbody tr").evaluateAll((rows) =>
    rows.map((row) =>
      Array.from(row.querySelectorAll("td"))
        .slice(0, 10)
        .map(
          (cell) =>
            cell.querySelector("[data-cell-warning]")?.textContent?.trim() ||
            cell.querySelector("[data-cell-value]")?.textContent ||
            "",
        ),
    ),
  );
  expect(actual.length).toBe(expected.length);
  for (let row = 0; row < expected.length; row += 1) {
    expect(
      JSON.stringify(actual[row]) === JSON.stringify(expected[row]),
      `Recipe ingredient row ${row + 1}`,
    ).toBe(true);
  }
  await table.locator("[data-edit-cell]").first().click();
  await expect(table.getByRole("textbox")).toHaveCount(1);
  const warningRows = table.locator('tbody tr[data-status="warning"]');
  await expect(warningRows).toHaveCount(warningRowCount);
  await expect(warningRows.first().locator("[data-warning-marker]")).toHaveText("Missing");
  await expect(warningRows.locator("[popover], [data-recipe-warning-trigger]")).toHaveCount(0);
});
