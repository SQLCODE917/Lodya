import { access } from "node:fs/promises";
import { resolve } from "node:path";

import { expect, test } from "@playwright/test";
import { readSheet } from "read-excel-file/node";

import { readCustomerDaysSheet } from "../../../../apps/backend/dist/workbook/read-customer-days-sheet.js";
import { readInputSheet } from "../../../../apps/backend/dist/workbook/read-input-sheet.js";
import { readRecipeSheet } from "../../../../apps/backend/dist/workbook/read-recipe-sheet.js";
import { readSettingsSheet } from "../../../../apps/backend/dist/workbook/read-settings-sheet.js";
import {
  CUSTOMER_MENUS_CONTRACT,
  deriveCustomerMenus,
  seedWorkbook,
} from "../../../../packages/core/dist/index.js";
import type { PlanningDay, WorkbookSeed } from "../../../../packages/core/dist/index.js";

const SHEETS: Readonly<Record<PlanningDay, string>> = {
  monday: "Monday Menu",
  tuesday: "Tuesday Menu",
  wednesday: "Wednesday Menu",
  thursday: "Thursday Menu",
  friday: "Friday Menu",
  saturday: "Saturday menu",
  sunday: "Sunday Menu ",
  nextMonday: "NextTuesdayMenus",
};

test("matches all private Workbook Customer Menu sheets without tracked operational values", async ({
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
  let seed: WorkbookSeed | undefined;
  await seedWorkbook(recipeRows, settings, [], customerRows, menuRows, {
    initialize: (value) => {
      seed = value;
    },
  });
  if (seed === undefined) throw new Error("Workbook Seed did not create Customer Menu records.");
  const snapshot = await deriveCustomerMenus(
    { list: () => seed.customers, find: () => null, replace: () => undefined },
    { list: () => seed.menuPositions, find: () => null, replace: () => undefined },
  );

  for (const [day, sheetName] of Object.entries(SHEETS) as [PlanningDay, string][]) {
    const rows = await readSheet(workbookPath, sheetName, { trim: false });
    snapshot.menus[day].forEach((menu, index) => {
      const column = index + 1;
      expect(rows[0]?.[column]).toBe(menu.displayName);
      expect(rows[1]?.[column]).toBe(`Day ${menu.mealPlanDay ?? ""}`);
      expect(
        rows
          .slice(2)
          .map((row) => row[column])
          .filter((value) => typeof value === "string" && value !== ""),
      ).toEqual(menu.items.map(({ dishName }) => dishName));
    });
  }

  const response = CUSTOMER_MENUS_CONTRACT.encodeResponse(snapshot);
  await page.route(`**${CUSTOMER_MENUS_CONTRACT.path}`, (route) =>
    route.fulfill({ status: response.status, headers: response.headers, body: response.body }),
  );
  await page.goto("/#customer-menus");
  await expect(
    page.getByRole("table", { name: "Monday Customer Menus" }).getByRole("row"),
  ).toHaveCount(6);
});
