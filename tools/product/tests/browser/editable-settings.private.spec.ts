import { access } from "node:fs/promises";
import { resolve } from "node:path";

import { expect, test } from "@playwright/test";

import { readRecipeSheet } from "../../../../apps/backend/dist/workbook/read-recipe-sheet.js";
import { readSettingsSheet } from "../../../../apps/backend/dist/workbook/read-settings-sheet.js";
import { LOAD_SETTINGS_CONTRACT, seedWorkbook } from "../../../../packages/core/dist/index.js";
import type { EditableSettings } from "../../../../packages/core/dist/index.js";

test("renders private Order filters without tracked scenario output", async ({ page }) => {
  const workbookPath = resolve(".local/seed/lodya-workbook.xlsx");
  await access(workbookPath);
  const [recipeRows, sourceSettings] = await Promise.all([
    readRecipeSheet(workbookPath),
    readSettingsSheet(workbookPath),
  ]);
  let settings: EditableSettings | undefined;
  await seedWorkbook(recipeRows, sourceSettings, [], [], [], {
    initialize: (seed) => {
      settings = seed.settings;
    },
  });
  if (settings === undefined) throw new Error("Workbook Seed did not create settings.");
  const response = LOAD_SETTINGS_CONTRACT.encodeResponse({ state: "available", settings });
  await page.route(`**${LOAD_SETTINGS_CONTRACT.path}`, (route) =>
    route.fulfill({ status: response.status, headers: response.headers, body: response.body }),
  );

  await page.goto("/#settings");

  await expect(page.getByRole("table", { name: "Order filters" })).toBeVisible();
  await expect(page.locator("#editable-settings-view code")).toHaveText([
    settings.freeTastingSkus[0] ?? "",
    settings.oneDayTastingSkus[0] ?? "",
  ]);
  await expect(
    page.locator('#editable-settings-view [data-field-key="healthyMealSkus"] [data-cell-value]'),
  ).toHaveText(settings.healthyMealSkus.join("\n"));
  await expect(page.locator("#editable-settings-view [data-edit-cell]")).toHaveCount(1);
});
