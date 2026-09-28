import { access } from "node:fs/promises";
import { resolve } from "node:path";

import { expect, test } from "@playwright/test";

import { readCustomerDaysSheet } from "../../../../apps/backend/dist/workbook/read-customer-days-sheet.js";
import { readInputSheet } from "../../../../apps/backend/dist/workbook/read-input-sheet.js";
import { readRecipeSheet } from "../../../../apps/backend/dist/workbook/read-recipe-sheet.js";
import { readSettingsSheet } from "../../../../apps/backend/dist/workbook/read-settings-sheet.js";
import {
  LIST_MENU_POSITIONS_CONTRACT,
  seedWorkbook,
} from "../../../../packages/core/dist/index.js";
import type { MenuPositionSnapshot } from "../../../../packages/core/dist/index.js";

test("renders private Workbook Menu Positions without tracked operational values", async ({
  page,
}) => {
  const workbookPath = resolve(".local/seed/lodya-workbook.xlsx");
  await access(workbookPath);
  const [recipeRows, settings, customerRows, menuRows] = await Promise.all([
    readRecipeSheet(workbookPath),
    readSettingsSheet(workbookPath),
    readCustomerDaysSheet(workbookPath),
    readInputSheet(workbookPath),
  ]);
  let snapshot: MenuPositionSnapshot | undefined;
  const report = await seedWorkbook(recipeRows, settings, [], customerRows, menuRows, {
    initialize: (seed) => {
      snapshot = { menuPositions: seed.menuPositions, warnings: [] };
    },
  });
  if (snapshot === undefined) throw new Error("Workbook Seed did not create Menu Positions.");
  snapshot = {
    ...snapshot,
    warnings: report.diagnostics.filter((diagnostic) => diagnostic.sheet === "Input"),
  };
  const response = LIST_MENU_POSITIONS_CONTRACT.encodeResponse(snapshot);
  await page.route(`**${LIST_MENU_POSITIONS_CONTRACT.path}`, (route) =>
    route.fulfill({ status: response.status, headers: response.headers, body: response.body }),
  );

  await page.goto("/#menu-assignments");

  const table = page.getByRole("table", { name: "Menu Assignments by Customer and Planning Day" });
  await expect(table.getByRole("row")).toHaveCount(56);
  await expect(table.getByText("Missing Recipe")).toHaveCount(58);
});
