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
  const response = LIST_RECIPES_CONTRACT.encodeResponse({
    recipes,
    warnings: recipes.flatMap(recipeWarnings),
  });
  await page.route(`**${LIST_RECIPES_CONTRACT.path}`, (route) =>
    route.fulfill({ status: response.status, headers: response.headers, body: response.body }),
  );

  await page.goto("/");

  const table = page.getByRole("table", { name: "Recipes in Workbook source order" });
  await expect(table.getByRole("row")).toHaveCount(356);
  await table.getByRole("button").first().click();
  await expect(page.getByRole("table", { name: "Recipe Components" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Recipe warnings" })).toBeVisible();
});
