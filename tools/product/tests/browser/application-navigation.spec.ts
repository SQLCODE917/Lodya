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
      chineseDishName: "粥",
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
  ];
}

test("navigates sections through fragments and preserves an unsaved Recipe edit", async ({
  page,
}) => {
  const recipes = buildRecipeSeed(workbookSeedRows()).seed.recipes;
  const response = LIST_RECIPES_CONTRACT.encodeResponse({
    recipes,
    warnings: recipes.flatMap(recipeWarnings),
  });
  let recipeRequestCount = 0;
  await page.route(`**${LIST_RECIPES_CONTRACT.path}`, (route) => {
    recipeRequestCount += 1;
    return route.fulfill({
      status: response.status,
      headers: response.headers,
      body: response.body,
    });
  });
  await page.route(`**${UPDATE_RECIPE_CONTRACT.path}`, (route) => {
    const parsed = UPDATE_RECIPE_CONTRACT.parseRequest({
      method: route.request().method(),
      path: new URL(route.request().url()).pathname,
      headers: route.request().headers(),
      body: route.request().postData() ?? "",
    });
    if (!parsed.ok) throw new Error("Expected a save envelope.");
    const response = UPDATE_RECIPE_CONTRACT.encodeResponse({
      outcome: "completed",
      sequence: parsed.value.sequence,
      result: {
        outcome: "updated",
        recipe: parsed.value.record,
        warnings: recipeWarnings(parsed.value.record),
      },
    });
    return route.fulfill({
      status: response.status,
      headers: response.headers,
      body: response.body,
    });
  });

  await page.goto("/");

  const navigation = page.getByRole("navigation", { name: "Kitchen navigation" });
  await expect(navigation.getByRole("link")).toHaveCount(7);
  await expect(page).toHaveURL(/#week$/);
  await expect(page.locator("#week")).toBeVisible();
  await navigation.getByRole("link", { name: "Recipes" }).click();
  await expect(page).toHaveURL(/#recipes$/);
  await expect(navigation.getByRole("link", { name: "Recipes" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await expect(page.locator("#recipes")).toBeVisible();
  await expect(page.locator("#orders")).toBeHidden();
  const tableFrame = page.locator("#recipes [data-table-frame]").first();
  await expect(tableFrame).toHaveCSS("overflow-x", "auto");
  await expect(tableFrame).toHaveCSS("margin-left", "0px");
  await expect(tableFrame).toHaveCSS("margin-right", "0px");

  const nameCell = page.locator('[data-field-key="2:chineseDishName"]');
  await nameCell.click();
  await page.getByRole("textbox", { name: /Chinese name ingredient 1/ }).fill("未保存的粥");
  await navigation.getByRole("link", { name: "Orders" }).click();
  await expect(page).toHaveURL(/#orders$/);
  await expect(page.getByRole("heading", { name: "Order Ledger", exact: true })).toBeFocused();
  await expect(page.locator("#recipes")).toBeHidden();
  await expect(page.locator("#orders")).toBeVisible();

  await navigation.getByRole("link", { name: "Recipes" }).click();
  await expect(nameCell.locator("[data-cell-value]")).toHaveText("未保存的粥");
  await page.goBack();
  await expect(page).toHaveURL(/#orders$/);
  await expect(page.locator("#orders")).toBeVisible();
  await page.goForward();
  await expect(page).toHaveURL(/#recipes$/);
  await expect(nameCell.locator("[data-cell-value]")).toHaveText("未保存的粥");
  expect(recipeRequestCount).toBe(1);

  await page.goto("/#orders");
  await expect(page.locator("#orders")).toBeVisible();
  await page.reload();
  await expect(page.locator("#orders")).toBeVisible();

  await page.goto("/#customer-days");
  await expect(page).toHaveURL(/#week$/);
  await expect(page.locator("#week")).toBeVisible();
  await expect(navigation.getByRole("link", { name: "Customer Days" })).toHaveCount(0);
  await expect(page.locator("#customer-days")).toHaveCount(0);
  await page.goto("/#settings");
  await expect(page).toHaveURL(/#week$/);
  await expect(page.locator("#settings")).toHaveCount(0);
  await page.goto("/#unknown");
  await expect(page).toHaveURL(/#week$/);
  await expect(page.locator("#week")).toBeVisible();
});

test("keeps fixed navigation outside the main column at wide and narrow widths", async ({
  page,
}) => {
  await page.goto("/#recipes");

  const navigation = page.getByRole("navigation", { name: "Kitchen navigation" });
  const main = page.locator("main");
  await expect(navigation).toHaveCSS("position", "fixed");
  await expect(navigation.locator("ul")).toHaveCSS("display", "grid");
  const wideNavigationBox = await navigation.boundingBox();
  const wideMainBox = await main.boundingBox();
  const wideViewport = page.viewportSize();
  if (wideNavigationBox === null || wideMainBox === null || wideViewport === null) {
    throw new Error("Expected wide navigation and main layout boxes.");
  }
  expect(wideNavigationBox.x + wideNavigationBox.width).toBeLessThanOrEqual(wideMainBox.x);
  await expect(main).toHaveCSS("max-width", "none");
  expect(wideMainBox.width).toBeGreaterThan(1024);
  expect(wideMainBox.x + wideMainBox.width).toBe(wideViewport.width - 16);

  await page.setViewportSize({ width: 700, height: 800 });
  await expect(navigation).toHaveCSS("position", "fixed");
  await expect(navigation.locator("ul")).toHaveCSS("display", "flex");
  const narrowNavigationBox = await navigation.boundingBox();
  const narrowMainBox = await main.boundingBox();
  if (narrowNavigationBox === null || narrowMainBox === null) {
    throw new Error("Expected narrow navigation and main layout boxes.");
  }
  expect(narrowNavigationBox.y + narrowNavigationBox.height).toBeLessThanOrEqual(narrowMainBox.y);
  expect(narrowMainBox.x).toBe(16);
  expect(narrowMainBox.x + narrowMainBox.width).toBe(684);
});
