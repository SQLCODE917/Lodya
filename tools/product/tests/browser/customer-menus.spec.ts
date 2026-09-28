import { expect, test } from "@playwright/test";

import {
  CUSTOMER_MENUS_CONTRACT,
  deriveCustomerMenus,
  seedWorkbook,
  type CustomerMenusSnapshot,
  type WorkbookSeed,
} from "../../../../packages/core/dist/index.js";

async function seededMenus(): Promise<CustomerMenusSnapshot> {
  let seed: WorkbookSeed | undefined;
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
        displayName: "First Customer",
        days: {
          monday: 1,
          tuesday: null,
          wednesday: null,
          thursday: null,
          friday: null,
          saturday: null,
          sunday: null,
          nextMonday: null,
        },
      },
      {
        sourceRow: 3,
        displayName: "Second Customer",
        days: {
          monday: 4,
          tuesday: 5,
          wednesday: null,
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
        customerDisplayName: "First Customer",
        displayGroup: 1,
        dishes: {
          monday: "Known Dish",
          tuesday: "Missing Dish",
          wednesday: null,
          thursday: null,
          friday: null,
          saturday: null,
          sunday: null,
          nextMonday: null,
        },
      },
      {
        sourceRow: 3,
        customerDisplayName: "Second Customer",
        displayGroup: 3,
        dishes: {
          monday: "Known Dish",
          tuesday: "Known Dish",
          wednesday: null,
          thursday: null,
          friday: null,
          saturday: null,
          sunday: null,
          nextMonday: null,
        },
      },
    ],
    {
      initialize: (value) => {
        seed = value;
      },
    },
  );
  if (seed === undefined) throw new Error("Workbook Seed did not create Customer Menu records.");
  return deriveCustomerMenus(
    { list: () => seed.customers, find: () => null, replace: () => undefined },
    { list: () => seed.menuPositions, find: () => null, replace: () => undefined },
  );
}

test("selects a Customer Menu day and preserves dishes for a skipped day", async ({ page }) => {
  const response = CUSTOMER_MENUS_CONTRACT.encodeResponse(await seededMenus());
  await page.route(`**${CUSTOMER_MENUS_CONTRACT.path}`, (route) =>
    route.fulfill({ status: response.status, headers: response.headers, body: response.body }),
  );

  await page.goto("/#customer-menus");
  await expect(page.getByRole("table", { name: "Monday Customer Menus" })).toContainText("Day 1");
  await page
    .getByRole("region", { name: "Customer Menus" })
    .getByLabel("Planning Day")
    .selectOption("tuesday");
  const table = page.getByRole("table", { name: "Tuesday Customer Menus" });
  await expect(table).toContainText("Skipped");
  await expect(table).toContainText("Missing Dish");
  await expect(table.getByText("Missing Recipe")).toBeVisible();
  await expect(table.getByRole("row")).toHaveCount(3);
});
