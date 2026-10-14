import { expect, test } from "@playwright/test";

import {
  PRODUCTION_LIST_CONTRACT,
  deriveProductionList,
  seedWorkbook,
  type ProductionListSnapshot,
  type WorkbookSeed,
} from "../../../../packages/core/dist/index.js";

async function seededProductionList(): Promise<ProductionListSnapshot> {
  let seed: WorkbookSeed | undefined;
  await seedWorkbook(
    [
      {
        sourceRow: 2,
        chineseDishName: "Known Dish",
        rawIngredient: "Ingredient",
        rawAmount: "1 unit",
        cookedIngredient: null,
        cookedAmount: null,
        chineseNote: null,
        englishDishName: "Known Dish EN",
        englishRawIngredient: "Ingredient EN",
        englishAmount: "1 unit",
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
          monday: 2,
          tuesday: null,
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
        customerDisplayName: "Second Customer",
        displayGroup: 3,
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
    ],
    {
      initialize: (value) => {
        seed = value;
      },
    },
  );
  if (seed === undefined) throw new Error("Workbook Seed did not create Production List records.");
  return deriveProductionList(
    { list: () => seed.menuPositions, find: () => null, replace: () => undefined },
    { list: () => seed.recipes, find: () => null, replace: () => undefined },
  );
}

test("shows grouped quantities and warnings while switching to an empty day", async ({ page }) => {
  const response = PRODUCTION_LIST_CONTRACT.encodeResponse(await seededProductionList());
  await page.route(`**${PRODUCTION_LIST_CONTRACT.path}`, (route) =>
    route.fulfill({ status: response.status, headers: response.headers, body: response.body }),
  );

  await page.goto("/#production-list");
  const monday = page.getByRole("table", { name: "Monday Production List" });
  await expect(monday.getByRole("row")).toHaveCount(3);
  await expect(monday.getByRole("row").nth(1)).toContainText("2");
  const view = page.getByRole("region", { name: "Production List" });
  await view.getByLabel("Planning Day").selectOption("tuesday");
  const tuesday = page.getByRole("table", { name: "Tuesday Production List" });
  const warningRow = tuesday.getByRole("row").nth(1);
  await expect(tuesday.getByRole("columnheader", { name: "Warnings" })).toHaveCount(0);
  await expect(warningRow).toHaveAttribute("data-status", "warning");
  await expect(warningRow).toContainText("Missing Dish");
  await expect(warningRow).toContainText("Missing Recipe");
  await expect(warningRow.locator("[data-warning-marker]")).toHaveText("Missing");
  await expect(warningRow).not.toContainText("The dish has no exact Recipe relationship.");
  await view.getByLabel("Planning Day").selectOption("sunday");
  await expect(
    page.getByRole("table", { name: "Sunday Production List" }).getByRole("row"),
  ).toHaveCount(1);
});
