import { access } from "node:fs/promises";
import { resolve } from "node:path";

import { expect, test } from "@playwright/test";
import { readSheet } from "read-excel-file/node";

import { readOrderSheet } from "../../../../apps/backend/dist/workbook/read-order-sheet.js";
import { readSettingsSheet } from "../../../../apps/backend/dist/workbook/read-settings-sheet.js";
import {
  HEALTHY_MEALS_CONTRACT,
  buildOrderSeed,
  workbookOrder,
  deriveHealthyMeals,
} from "../../../../packages/core/dist/index.js";

test("matches the private Workbook HealthyMeals sheet without tracked Order values", async ({
  page,
}) => {
  const workbookPath = resolve(".local/seed/lodya-workbook.xlsx");
  await access(workbookPath);
  const [orderRows, settings, workbookRows] = await Promise.all([
    readOrderSheet(workbookPath),
    readSettingsSheet(workbookPath),
    readSheet(workbookPath, "HealthyMeals", { trim: false }),
  ]);
  const rows = await deriveHealthyMeals(
    {
      hasOrders: () => orderRows.length > 0,
      candidates: () => buildOrderSeed(orderRows).map(workbookOrder),
    },
    { load: () => settings },
  );
  const expected = workbookRows.slice(1).map((row) => ({
    firstName: row[0],
    lastName: row[1],
    shippingAddress: row[2] ?? null,
    phone: row[3],
    orderNumber: String(row[4]),
    healthyMealsDeliveryDate: row[5] instanceof Date ? row[5].toISOString().slice(0, 10) : null,
    healthyMealsNote: row[6] ?? null,
    lineItemProductName: row[7],
    lineItemQuantity: row[8],
  }));
  if ("state" in rows) throw Error("Expected Workbook report rows");
  expect(
    rows.map(({ sourceRow, contactRole, destination, reviewFields, ...values }) => values),
  ).toEqual(expected);
  expect(
    rows.every(
      (row) =>
        row.sourceRow >= 2 && row.contactRole === "recorded" && row.reviewFields.length === 0,
    ),
  ).toBe(true);

  const response = HEALTHY_MEALS_CONTRACT.encodeResponse(rows);
  await page.route(`**${HEALTHY_MEALS_CONTRACT.path}`, (route) =>
    route.fulfill({ status: response.status, headers: response.headers, body: response.body }),
  );
  await page.goto("/#healthy-meals");
  await expect(
    page
      .getByRole("table", { name: "Healthy Meal Order Lines for the current planning range" })
      .getByRole("row"),
  ).toHaveCount(rows.length + 1);
});
