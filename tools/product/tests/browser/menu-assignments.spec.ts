import { expect, test } from "@playwright/test";

import {
  LIST_MENU_POSITIONS_CONTRACT,
  UPDATE_MENU_POSITION_CONTRACT,
  seedWorkbook,
  type MenuPosition,
  type MenuPositionDiagnostic,
} from "../../../../packages/core/dist/index.js";

async function seededMenu() {
  let menuPositions: readonly MenuPosition[] | undefined;
  let warnings: readonly MenuPositionDiagnostic[] = [];
  await seedWorkbook(
    [
      {
        sourceRow: 2,
        chineseDishName: "Known Dish",
        rawIngredient: null,
        rawAmount: null,
        cookedIngredient: null,
        cookedAmount: null,
        chineseNote: null,
        englishDishName: "Known",
        englishRawIngredient: null,
        englishAmount: null,
        englishNote: null,
      },
    ],
    {
      freeTastingSkus: ["FREE"],
      oneDayTastingSkus: ["ONE"],
      healthyMealSkus: ["HEALTHY"],
      planningDateFrom: "2026-01-01",
      planningDateTo: "2026-01-07",
    },
    [],
    [
      {
        sourceRow: 2,
        displayName: "Test Customer",
        days: {
          monday: 1,
          tuesday: null,
          wednesday: 3,
          thursday: null,
          friday: null,
          saturday: null,
          sunday: null,
          nextMonday: null,
        },
      },
    ],
    [
      {
        sourceRow: 2,
        customerDisplayName: "Test Customer",
        displayGroup: 1,
        dishes: {
          monday: "Known Dish",
          tuesday: null,
          wednesday: "Missing Dish",
          thursday: null,
          friday: null,
          saturday: null,
          sunday: null,
          nextMonday: null,
        },
      },
    ],
    {
      initialize: (seed) => {
        menuPositions = seed.menuPositions;
      },
    },
  ).then((report) => {
    warnings = report.diagnostics.filter(
      (diagnostic): diagnostic is MenuPositionDiagnostic => diagnostic.sheet === "Input",
    );
  });
  if (menuPositions === undefined) throw new Error("Workbook Seed did not create Menu Positions.");
  return { menuPositions, warnings };
}

test("edits dishes and Display Group through one Menu Position save", async ({ page }) => {
  await page.setViewportSize({ width: 600, height: 800 });
  const seeded = await seededMenu();
  const list = LIST_MENU_POSITIONS_CONTRACT.encodeResponse(seeded);
  let submitted: MenuPosition | undefined;
  await page.route(`**${LIST_MENU_POSITIONS_CONTRACT.path}`, (route) =>
    route.fulfill({ status: list.status, headers: list.headers, body: list.body }),
  );
  await page.route(`**${UPDATE_MENU_POSITION_CONTRACT.path}`, async (route) => {
    const parsed = UPDATE_MENU_POSITION_CONTRACT.parseRequest({
      method: route.request().method(),
      path: new URL(route.request().url()).pathname,
      headers: route.request().headers(),
      body: route.request().postData() ?? "",
    });
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    submitted = parsed.value.record;
    const saved = {
      ...parsed.value.record,
      assignments: {
        ...parsed.value.record.assignments,
        tuesday: {
          planningDay: "tuesday" as const,
          dishName: "Known Dish",
          recipeSourceKey: "zh:Known Dish",
        },
      },
    };
    const response = UPDATE_MENU_POSITION_CONTRACT.encodeResponse({
      outcome: "completed",
      sequence: JSON.parse(route.request().postData() ?? "{}").sequence,
      result: {
        outcome: "updated",
        menuPosition: saved,
        warnings: [],
      },
    });
    await route.fulfill({
      status: response.status,
      headers: response.headers,
      body: response.body,
    });
  });

  await page.goto("/#menu-assignments");
  const table = page.getByRole("table", { name: "Menu Assignments by Customer and Planning Day" });
  await expect(table.getByRole("row")).toHaveCount(2);
  const tableFrame = page.locator("#menu-assignments [data-table-frame]");
  await expect(tableFrame).toHaveCSS("overflow-x", "auto");
  const tableFrameWidths = await tableFrame.evaluate((element) => ({
    clientWidth: element.clientWidth,
    scrollWidth: element.scrollWidth,
  }));
  expect(tableFrameWidths.scrollWidth).toBeGreaterThan(tableFrameWidths.clientWidth);
  const scrollLeft = await tableFrame.evaluate((element) => {
    element.scrollLeft = element.scrollWidth;
    return element.scrollLeft;
  });
  expect(scrollLeft).toBeGreaterThan(0);
  const pageWidths = await page.evaluate(() => ({
    clientWidth: document.documentElement.clientWidth,
    scrollWidth: document.documentElement.scrollWidth,
  }));
  expect(pageWidths.scrollWidth).toBe(pageWidths.clientWidth);
  await expect(table.getByText("Missing Recipe")).toBeVisible();
  await table.getByLabel("Monday for Test Customer position 1", { exact: true }).fill("");
  await table
    .getByLabel("Tuesday for Test Customer position 1", { exact: true })
    .fill("Known Dish");
  await table.getByLabel("Display Group for Test Customer position 1").fill("4");
  await table.getByRole("button", { name: "Save" }).click();
  await expect(page.locator("[data-menu-message]")).toHaveText("Menu Position saved.");
  expect(submitted).toMatchObject({
    displayGroup: 4,
    assignments: { monday: null, tuesday: { dishName: "Known Dish", recipeSourceKey: null } },
  });
});
