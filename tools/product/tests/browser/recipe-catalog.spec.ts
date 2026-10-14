import { expect, test, type Page, type Route } from "@playwright/test";
import {
  LIST_RECIPES_CONTRACT,
  UPDATE_RECIPE_CONTRACT,
  buildRecipeSeed,
  recipeWarnings,
  updateRecipeCatalog,
  type Recipe,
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

async function mockRecipes(page: Page, options: { delay?: boolean; rejectFirst?: boolean } = {}) {
  let recipes = buildRecipeSeed(workbookSeedRows()).seed.recipes;
  const requests: Recipe[] = [];
  const replies: (() => Promise<void>)[] = [];
  const list = LIST_RECIPES_CONTRACT.encodeResponse({
    recipes,
    warnings: recipes.flatMap(recipeWarnings),
  });
  await page.route(`**${LIST_RECIPES_CONTRACT.path}`, (route) =>
    route.fulfill({ status: list.status, headers: list.headers, body: list.body }),
  );
  await page.route(`**${UPDATE_RECIPE_CONTRACT.path}`, async (route: Route) => {
    const parsed = UPDATE_RECIPE_CONTRACT.parseRequest({
      method: route.request().method(),
      path: new URL(route.request().url()).pathname,
      headers: route.request().headers(),
      body: route.request().postData() ?? "",
    });
    if (!parsed.ok) throw new Error("Expected a valid Recipe save envelope.");
    requests.push(parsed.value.record);
    const result =
      options.rejectFirst && requests.length === 1
        ? {
            outcome: "invalid" as const,
            diagnostics: [
              {
                code: "RECIPE_NAME_REQUIRED" as const,
                field: "recipeName" as const,
                message: "A Recipe must contain a Chinese or English name.",
              },
            ],
          }
        : await updateRecipeCatalog(parsed.value.record, {
            list: () => recipes,
            find: (key) => recipes.find(({ sourceKey }) => sourceKey === key) ?? null,
            replace: (record) => {
              recipes = recipes.map((candidate) =>
                candidate.sourceKey === record.sourceKey ? record : candidate,
              );
            },
          });
    const response = UPDATE_RECIPE_CONTRACT.encodeResponse({
      outcome: "completed",
      sequence: parsed.value.sequence,
      result,
    });
    const reply = () =>
      route.fulfill({ status: response.status, headers: response.headers, body: response.body });
    if (options.delay) {
      replies.push(reply);
      return;
    }
    await reply();
  });
  await page.goto("/#recipes");
  await expect(page.getByRole("table", { name: "Recipes", exact: true })).toBeVisible();
  return { requests, replies };
}

test("edits directly, selects text, renames the Recipe, and deduplicates Enter plus blur", async ({
  page,
}) => {
  const { requests } = await mockRecipes(page);
  const table = page.getByRole("table", { name: "Recipes", exact: true });
  await expect(table.getByRole("columnheader")).toHaveText([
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
  ]);
  await expect(table.getByRole("button")).toHaveCount(0);
  await table.locator('[data-field-key="2:chineseDishName"]').click();
  const name = page.getByRole("textbox", { name: /Chinese name ingredient 1/ });
  await name.fill("早餐粥");
  await name.press("Enter");
  await expect(page.locator("#recipe-catalog-view [data-edit-message]")).toHaveText(
    "All changes saved.",
  );
  await table.locator('[data-field-key="47:rawAmount"]').click();
  const amount = page.getByRole("textbox", { name: /Raw amount\/portion ingredient 2/ });
  expect(
    await amount.evaluate((element) => {
      const input = element as HTMLInputElement;
      return [input.selectionStart, input.selectionEnd, input.value.length];
    }),
  ).toEqual([0, 6, 6]);
  await amount.fill("4 cups");
  await amount.press("Enter");
  await page.getByRole("heading", { name: "Recipe Catalog" }).click();
  await expect.poll(() => requests.length).toBe(2);
  expect(requests[1]?.components[1]?.rawAmount).toBe("4 cups");
  expect(requests[1]?.components.map(({ chineseDishName }) => chineseDishName)).toEqual([
    "早餐粥",
    "早餐粥",
  ]);
  await expect(table.locator("[data-warning-marker]")).toHaveCount(0);
});

test("persists every ingredient column through the shared editor", async ({ page }) => {
  const { requests } = await mockRecipes(page);
  const values = {
    chineseDishName: "小米粥",
    rawIngredient: "小米",
    rawAmount: "1/3杯",
    cookedIngredient: "熟小米",
    cookedAmount: "1杯",
    chineseNote: "慢煮\n保溫",
    englishDishName: "Millet congee",
    englishRawIngredient: "Millet",
    englishAmount: "0.34 cup",
    englishNote: "Simmer gently\nKeep warm",
  };
  for (const [field, value] of Object.entries(values)) {
    const cell = page.locator(`#recipe-catalog-view [data-field-key="2:${field}"]`);
    await cell.click();
    const input = cell.locator("input, textarea");
    await input.fill(value);
    await input.press("Enter");
    await expect(page.locator("#recipe-catalog-view [data-edit-message]")).toHaveText(
      "All changes saved.",
    );
    await expect(input).toHaveValue(value);
  }
  expect(requests).toHaveLength(10);
  expect(requests.at(-1)).toMatchObject({
    sourceKey: "en:Morning Congee",
    chineseName: values.chineseDishName,
    englishName: values.englishDishName,
    components: [
      { sourceRow: 2, ...values },
      {
        sourceRow: 47,
        chineseDishName: values.chineseDishName,
        englishDishName: values.englishDishName,
        rawIngredient: "Water",
      },
    ],
  });
});

test("preserves native editor, selection, scroll, and newer text while responses arrive backwards", async ({
  page,
}) => {
  await page.setViewportSize({ width: 600, height: 800 });
  const { requests, replies } = await mockRecipes(page, { delay: true });
  const table = page.getByRole("table", { name: "Recipes", exact: true });
  const tableNode = await table.elementHandle();
  await table.locator('[data-field-key="2:rawIngredient"]').click();
  const first = page.getByRole("textbox", { name: /Raw ingredient ingredient 1/ });
  await first.fill("Millet");
  await first.press("Tab");
  const next = page.getByRole("textbox", { name: /Raw amount\/portion ingredient 1/ });
  await next.fill("0.34 cup");
  await next.press("Enter");
  await next.fill("Unfinished");
  await next.evaluate((element) => (element as HTMLInputElement).setSelectionRange(2, 5));
  const inputNode = await next.elementHandle();
  const frame = page.locator("#recipe-catalog-view [data-table-frame]");
  await frame.evaluate((element) => {
    element.scrollLeft = 120;
  });
  const scroll = await frame.evaluate((element) => element.scrollLeft);
  expect(scroll).toBeGreaterThan(0);
  const before = await next.boundingBox();
  await expect.poll(() => replies.length).toBe(2);
  expect(requests[1]?.components[0]).toMatchObject({
    rawIngredient: "Millet",
    rawAmount: "0.34 cup",
  });
  await replies[1]?.();
  await replies[0]?.();
  await expect(next).toHaveValue("Unfinished");
  expect(
    await inputNode?.evaluate(
      (element) => element.isConnected && document.activeElement === element,
    ),
  ).toBe(true);
  expect(
    await next.evaluate((element) => {
      const input = element as HTMLInputElement;
      return [input.selectionStart, input.selectionEnd];
    }),
  ).toEqual([2, 5]);
  expect(await tableNode?.evaluate((element) => element.isConnected)).toBe(true);
  expect(await next.boundingBox()).toEqual(before);
  expect(await frame.evaluate((element) => element.scrollLeft)).toBe(scroll);
  await next.press("Escape");
  await expect(next).toHaveValue("0.34 cup");
  await page.getByRole("heading", { name: "Recipe Catalog" }).click();
  await expect.poll(() => requests.length).toBe(2);
});

test("retains rejected values and retries the latest whole Recipe", async ({ page }) => {
  const { requests } = await mockRecipes(page, { rejectFirst: true });
  await page.locator('[data-field-key="2:rawIngredient"]').click();
  const input = page.getByRole("textbox", { name: /Raw ingredient ingredient 1/ });
  await input.fill("Millet");
  await input.press("Enter");
  await expect(page.locator("#recipe-catalog-view [data-edit-message]")).toContainText(
    "must contain",
  );
  await expect(input).toHaveValue("Millet");
  await page.getByRole("button", { name: "Retry", exact: true }).click();
  await expect(page.locator("#recipe-catalog-view [data-edit-message]")).toHaveText(
    "All changes saved.",
  );
  expect(requests).toHaveLength(2);
  expect(requests[1]?.components[0]?.rawIngredient).toBe("Millet");
});

test("supports multiline notes, composition Enter, and unchanged blur", async ({ page }) => {
  const { requests } = await mockRecipes(page);
  await page.locator('[data-field-key="2:englishNote"]').click();
  const note = page.getByRole("textbox", { name: /English note ingredient 1/ });
  await note.fill("Keep warm");
  await note.press("Shift+Enter");
  await note.press("End");
  await note.press("a");
  await note.dispatchEvent("compositionstart", { data: "" });
  await note.press("Enter");
  expect(requests).toHaveLength(0);
  await note.dispatchEvent("compositionend", { data: "粥" });
  await note.press("Enter");
  await expect.poll(() => requests.length).toBe(1);
  expect(requests[0]?.components[0]?.englishNote).toContain("\n");
  await page.getByRole("heading", { name: "Recipe Catalog" }).click();
  await expect(page.locator("#recipe-catalog-view [data-edit-message]")).toHaveText(
    "All changes saved.",
  );
  expect(requests).toHaveLength(1);
});

test("commits on blur and cancels an unfinished value with Escape", async ({ page }) => {
  const { requests } = await mockRecipes(page);
  await page.locator('[data-field-key="2:rawIngredient"]').click();
  const input = page.getByRole("textbox", { name: /Raw ingredient ingredient 1/ });
  await input.fill("Discard me");
  await input.press("Escape");
  await expect(input).toHaveValue("Rice");
  await input.fill("Millet");
  await page.getByRole("heading", { name: "Recipe Catalog" }).click();
  await expect.poll(() => requests.length).toBe(1);
  await expect(page.locator("#recipe-catalog-view [data-edit-message]")).toHaveText(
    "All changes saved.",
  );
});

test("supports Shift+Tab without saving unchanged values and recovers transport failures", async ({
  page,
}) => {
  const { requests } = await mockRecipes(page);
  await page.locator('[data-field-key="2:rawIngredient"]').click();
  const ingredient = page.getByRole("textbox", { name: /Raw ingredient ingredient 1/ });
  await ingredient.press("Tab");
  await page.getByRole("textbox", { name: /Raw amount\/portion ingredient 1/ }).press("Shift+Tab");
  await expect(ingredient).toBeFocused();
  expect(requests).toHaveLength(0);
  const abort = (route: Route) => route.abort("failed");
  await page.route(`**${UPDATE_RECIPE_CONTRACT.path}`, abort);
  await ingredient.fill("Millet");
  await ingredient.press("Enter");
  await expect(page.locator("#recipe-catalog-view [data-edit-message]")).toContainText(
    "Your edits are retained",
  );
  await expect(ingredient).toHaveValue("Millet");
  await page.unroute(`**${UPDATE_RECIPE_CONTRACT.path}`, abort);
  await page.getByRole("button", { name: "Retry", exact: true }).click();
  await expect(page.locator("#recipe-catalog-view [data-edit-message]")).toHaveText(
    "All changes saved.",
  );
  expect(requests[0]?.components[0]?.rawIngredient).toBe("Millet");
});

test("registers a leave warning for unfinished or pending work and removes it after acknowledgement", async ({
  page,
}) => {
  const { replies } = await mockRecipes(page, { delay: true });
  const prevented = () =>
    page.evaluate(() => {
      const event = new Event("beforeunload", { cancelable: true });
      window.dispatchEvent(event);
      return event.defaultPrevented;
    });
  expect(await prevented()).toBe(false);
  await page.locator('[data-field-key="2:rawIngredient"]').click();
  const ingredient = page.getByRole("textbox", { name: /Raw ingredient ingredient 1/ });
  await ingredient.fill("Millet");
  expect(await prevented()).toBe(true);
  await expect.poll(() => replies.length).toBe(1);
  await replies[0]?.();
  await expect(page.locator("#recipe-catalog-view [data-edit-message]")).toHaveText(
    "All changes saved.",
  );
  expect(await prevented()).toBe(false);
});
