import { access } from "node:fs/promises";
import { resolve } from "node:path";

import { expect, test } from "@playwright/test";
import { readSheet } from "read-excel-file/node";

import { readCustomerDaysSheet } from "../../../../apps/backend/dist/workbook/read-customer-days-sheet.js";
import { readInputSheet } from "../../../../apps/backend/dist/workbook/read-input-sheet.js";
import { readRecipeSheet } from "../../../../apps/backend/dist/workbook/read-recipe-sheet.js";
import { readSettingsSheet } from "../../../../apps/backend/dist/workbook/read-settings-sheet.js";
import {
  PRODUCTION_LIST_CONTRACT,
  deriveProductionList,
  seedWorkbook,
  type PlanningDay,
  type WorkbookSeed,
} from "../../../../packages/core/dist/index.js";

const CHINESE_COLUMNS: Readonly<Record<PlanningDay, number>> = {
  monday: 0,
  tuesday: 3,
  wednesday: 6,
  thursday: 9,
  friday: 12,
  saturday: 15,
  sunday: 18,
  nextMonday: 21,
};

const ENGLISH_COLUMNS: Readonly<Partial<Record<PlanningDay, readonly [number, number, number]>>> = {
  monday: [0, 1, 2],
  tuesday: [3, 5, 6],
  wednesday: [7, 8, 9],
  thursday: [10, 11, 12],
  friday: [13, 14, 15],
  saturday: [16, 18, 19],
};

test("matches private Workbook bilingual Production List formulas without tracked values", async ({
  page,
}) => {
  const workbookPath = resolve(".local/seed/lodya-workbook.xlsx");
  await access(workbookPath);
  const [recipeRows, settings, customerRows, menuRows, chineseRows, englishRows] =
    await Promise.all([
      readRecipeSheet(workbookPath),
      readSettingsSheet(workbookPath),
      readCustomerDaysSheet(workbookPath),
      readInputSheet(workbookPath),
      readSheet(workbookPath, "DishesByDay", { trim: false }),
      readSheet(workbookPath, "DishesByDayEN", { trim: false }),
    ]);
  let seed: WorkbookSeed | undefined;
  await seedWorkbook(recipeRows, settings, [], customerRows, menuRows, {
    initialize: (value) => {
      seed = value;
    },
  });
  if (seed === undefined) throw new Error("Workbook Seed did not create Production List records.");
  const snapshot = await deriveProductionList(
    { list: () => seed.menuPositions, find: () => null, replace: () => undefined },
    { list: () => seed.recipes, find: () => null, replace: () => undefined },
  );

  for (const [day, column] of Object.entries(CHINESE_COLUMNS) as [PlanningDay, number][]) {
    const expected = chineseRows.slice(1).flatMap((row) =>
      typeof row[column] === "string" &&
      row[column] !== "#N/A" &&
      typeof row[column + 1] === "number"
        ? [
            {
              dishName: row[column],
              quantity: row[column + 1],
              chinesePreparation: row[column + 2] ?? "",
            },
          ]
        : [],
    );
    expect(
      snapshot.lists[day].map(({ dishName, quantity, chinesePreparation }) => ({
        dishName,
        quantity,
        chinesePreparation,
      })),
    ).toEqual(expected);
  }

  for (const [day, columns] of Object.entries(ENGLISH_COLUMNS) as [
    PlanningDay,
    readonly [number, number, number],
  ][]) {
    const [nameColumn, quantityColumn, preparationColumn] = columns;
    snapshot.lists[day].forEach((row, index) => {
      const workbookRow = englishRows[index + 1] ?? [];
      if (typeof workbookRow[nameColumn] === "string" && workbookRow[nameColumn] !== "") {
        expect(workbookRow[nameColumn], `${day} English name row ${index + 2}`).toBe(
          row.englishName,
        );
      }
      expect(workbookRow[quantityColumn], `${day} quantity row ${index + 2}`).toBe(row.quantity);
      expect(
        workbookRow[preparationColumn] ?? "",
        `${day} English preparation row ${index + 2}`,
      ).toBe(row.englishPreparation);
    });
  }
  expect(snapshot.lists.sunday).toEqual([]);
  expect(snapshot.lists.nextMonday).toEqual([]);

  const response = PRODUCTION_LIST_CONTRACT.encodeResponse(snapshot);
  await page.route(`**${PRODUCTION_LIST_CONTRACT.path}`, (route) =>
    route.fulfill({ status: response.status, headers: response.headers, body: response.body }),
  );
  await page.goto("/#production-list");
  await expect(
    page.getByRole("table", { name: "Monday Production List" }).getByRole("row"),
  ).toHaveCount(snapshot.lists.monday.length + 1);
});
