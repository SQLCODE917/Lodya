import { expect, test, type Page } from "@playwright/test";
import {
  LOAD_SETTINGS_CONTRACT,
  UPDATE_SETTINGS_CONTRACT,
  seedWorkbook,
  updateEditableSettings,
  type EditableSettings,
} from "../../../../packages/core/dist/index.js";
const RECIPE_ROW = {
  sourceRow: 2,
  chineseDishName: "Test dish",
  rawIngredient: null,
  rawAmount: null,
  cookedIngredient: null,
  cookedAmount: null,
  chineseNote: null,
  englishDishName: "Test Dish",
  englishRawIngredient: null,
  englishAmount: null,
  englishNote: null,
};

async function seededSettings() {
  let settings: EditableSettings | undefined;
  await seedWorkbook(
    [RECIPE_ROW],
    {
      freeTastingSkus: ["FREE-SEED"],
      oneDayTastingSkus: ["ONE-SEED"],
      healthyMealSkus: ["HEALTHY-A", "HEALTHY-B"],
      planningDateFrom: "2026-01-01",
      planningDateTo: "2026-01-07",
    },
    [],
    [],
    [],
    {
      initialize: (seed) => {
        settings = seed.settings;
      },
    },
  );
  if (settings === undefined) throw new Error("Workbook Seed did not create settings.");
  return settings;
}

async function mockSettings(page: Page) {
  let stored = await seededSettings();
  const requests: EditableSettings[] = [];
  const list = LOAD_SETTINGS_CONTRACT.encodeResponse({ state: "available", settings: stored });
  await page.route(`**${LOAD_SETTINGS_CONTRACT.path}`, (route) =>
    route.fulfill({ status: list.status, headers: list.headers, body: list.body }),
  );
  await page.route(`**${UPDATE_SETTINGS_CONTRACT.path}`, async (route) => {
    const parsed = UPDATE_SETTINGS_CONTRACT.parseRequest({
      method: route.request().method(),
      path: new URL(route.request().url()).pathname,
      headers: route.request().headers(),
      body: route.request().postData() ?? "",
    });
    if (!parsed.ok) throw new Error("Expected a valid Settings save envelope.");
    requests.push(parsed.value.record);
    const result = await updateEditableSettings(parsed.value.record, {
      load: () => stored,
      replace: (settings) => {
        stored = settings;
      },
    });
    const response = UPDATE_SETTINGS_CONTRACT.encodeResponse({
      outcome: "completed",
      sequence: parsed.value.sequence,
      result,
    });
    await route.fulfill({
      status: response.status,
      headers: response.headers,
      body: response.body,
    });
  });
  await page.goto("/#settings");
  await expect(page.getByRole("table", { name: "Workbook settings" })).toBeVisible();
  return { requests };
}
async function edit(page: Page, key: string, value: string) {
  const cell = page.locator(`#editable-settings-view [data-field-key="${key}"]`);
  await cell.click();
  const input = cell.locator("input, textarea");
  await input.fill(value);
  await input.press("Enter");
}

test("edits every Settings field and repairs a cross-field date failure", async ({ page }) => {
  const { requests } = await mockSettings(page);
  await edit(page, "freeTastingSkus", "FREE-NEW\nFREE-SECOND");
  await edit(page, "oneDayTastingSkus", "ONE-NEW");
  await edit(page, "healthyMealSkus", "HEALTHY-NEW");
  await edit(page, "planningDateFrom", "2026-02-01");
  await expect(page.locator("#editable-settings-view [data-edit-message]")).toContainText(
    "on or after",
  );
  await edit(page, "planningDateTo", "2026-02-08");
  await expect(page.locator("#editable-settings-view [data-edit-message]")).toHaveText(
    "All changes saved.",
  );
  expect(requests.at(-1)).toEqual({
    freeTastingSkus: ["FREE-NEW", "FREE-SECOND"],
    oneDayTastingSkus: ["ONE-NEW"],
    healthyMealSkus: ["HEALTHY-NEW"],
    planningDateFrom: "2026-02-01",
    planningDateTo: "2026-02-08",
  });
  expect(requests).toHaveLength(5);
  await expect(page.getByRole("button", { name: "Save Editable Settings" })).toHaveCount(0);
});

test("retains duplicate SKU edits and accepts a correction without rebuilding the active input", async ({
  page,
}) => {
  const { requests } = await mockSettings(page);
  await edit(page, "healthyMealSkus", "SAME\nSAME");
  await expect(page.locator("#editable-settings-view [data-edit-message]")).toContainText(
    "duplicates SKU",
  );
  const textarea = page.locator("#editable-settings-view textarea");
  await expect(textarea).toHaveValue("SAME\nSAME");
  const node = await textarea.elementHandle();
  await textarea.fill("SAME\nOTHER");
  await textarea.press("Enter");
  await expect(page.locator("#editable-settings-view [data-edit-message]")).toHaveText(
    "All changes saved.",
  );
  expect(
    await node?.evaluate((element) => element.isConnected && document.activeElement === element),
  ).toBe(true);
  expect(requests.at(-1)?.healthyMealSkus).toEqual(["SAME", "OTHER"]);
});
