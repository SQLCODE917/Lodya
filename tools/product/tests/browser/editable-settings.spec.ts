import { expect, test } from "@playwright/test";

import {
  LOAD_SETTINGS_CONTRACT,
  UPDATE_SETTINGS_CONTRACT,
  seedWorkbook,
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

test("edits every Workbook setting group through one explicit save", async ({ page }) => {
  const settings = await seededSettings();
  const loadResponse = LOAD_SETTINGS_CONTRACT.encodeResponse({ state: "available", settings });
  let submitted: EditableSettings | undefined;
  await page.route(`**${LOAD_SETTINGS_CONTRACT.path}`, (route) =>
    route.fulfill({
      status: loadResponse.status,
      headers: loadResponse.headers,
      body: loadResponse.body,
    }),
  );
  await page.route(`**${UPDATE_SETTINGS_CONTRACT.path}`, async (route) => {
    const parsed = UPDATE_SETTINGS_CONTRACT.parseRequest({
      method: route.request().method(),
      path: new URL(route.request().url()).pathname,
      headers: route.request().headers(),
      body: route.request().postData() ?? "",
    });
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    submitted = parsed.value.record;
    const response = UPDATE_SETTINGS_CONTRACT.encodeResponse({
      outcome: "completed",
      sequence: JSON.parse(route.request().postData() ?? "{}").sequence,
      result: {
        outcome: "updated",
        settings: parsed.value.record,
      },
    });
    await route.fulfill({
      status: response.status,
      headers: response.headers,
      body: response.body,
    });
  });

  await page.goto("/#settings");
  await expect(page.getByRole("table", { name: "SKU filters" })).toBeVisible();
  await page.getByLabel("Free Tastings SKUs").fill("FREE-NEW\nFREE-SECOND");
  await page.getByLabel("1-Day Tasting SKUs").fill("ONE-NEW");
  await page.getByLabel("Healthy Meals SKUs").fill("HEALTHY-NEW");
  await page.getByLabel("Planning date from").fill("2026-02-01");
  await page.getByLabel("Planning date to").fill("2026-02-08");
  await page.getByRole("button", { name: "Save Editable Settings" }).click();

  await expect(page.locator("[data-settings-message]")).toHaveText("Editable Settings saved.");
  expect(submitted).toEqual({
    freeTastingSkus: ["FREE-NEW", "FREE-SECOND"],
    oneDayTastingSkus: ["ONE-NEW"],
    healthyMealSkus: ["HEALTHY-NEW"],
    planningDateFrom: "2026-02-01",
    planningDateTo: "2026-02-08",
  });
});

test("shows Core settings validation without discarding edits", async ({ page }) => {
  const settings = await seededSettings();
  const loadResponse = LOAD_SETTINGS_CONTRACT.encodeResponse({ state: "available", settings });
  await page.route(`**${LOAD_SETTINGS_CONTRACT.path}`, (route) =>
    route.fulfill({
      status: loadResponse.status,
      headers: loadResponse.headers,
      body: loadResponse.body,
    }),
  );
  await page.route(`**${UPDATE_SETTINGS_CONTRACT.path}`, async (route) => {
    const response = UPDATE_SETTINGS_CONTRACT.encodeResponse({
      outcome: "completed",
      sequence: JSON.parse(route.request().postData() ?? "{}").sequence,
      result: {
        outcome: "invalid",
        diagnostics: [
          {
            code: "DATE_RANGE_INVALID",
            field: "planningDateTo",
            index: null,
            message: "planningDateTo must be on or after planningDateFrom.",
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

  await page.goto("/#settings");
  await page.getByLabel("Planning date from").fill("2026-02-08");
  await page.getByLabel("Planning date to").fill("2026-02-01");
  await page.getByRole("button", { name: "Save Editable Settings" }).click();
  await expect(page.locator("[data-settings-message]")).toHaveText(
    "planningDateTo must be on or after planningDateFrom.",
  );
  await expect(page.getByLabel("Planning date from")).toHaveValue("2026-02-08");
});
