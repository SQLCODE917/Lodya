import { access } from "node:fs/promises";
import { resolve } from "node:path";

import { expect, test } from "@playwright/test";
import { readSheet } from "read-excel-file/node";

import { readOrderSheet } from "../../../../apps/backend/dist/workbook/read-order-sheet.js";
import { readSettingsSheet } from "../../../../apps/backend/dist/workbook/read-settings-sheet.js";
import {
  FREE_TASTINGS_CONTRACT,
  buildOrderSeed,
  workbookOrder,
  deriveFreeTastings,
} from "../../../../packages/core/dist/index.js";

test("matches the private Workbook FreeTastings sheet without tracked Order values", async ({
  page,
}) => {
  const workbookPath = resolve(".local/seed/lodya-workbook.xlsx");
  await access(workbookPath);
  const [orderRows, settings, workbookRows] = await Promise.all([
    readOrderSheet(workbookPath),
    readSettingsSheet(workbookPath),
    readSheet(workbookPath, "FreeTastings", { trim: false }),
  ]);
  const rows = await deriveFreeTastings(
    {
      hasOrders: () => orderRows.length > 0,
      candidates: () => buildOrderSeed(orderRows).map(workbookOrder),
    },
    { load: () => settings },
  );
  const expected = workbookRows.slice(1).map((row) => ({
    firstName: row[0],
    lastName: row[1],
    recurringDeliveryAddress: row[2] ?? null,
    phone: row[3],
    orderNumber: String(row[4]),
    freeTastingDeliveryDate:
      row[5] instanceof Date ? row[5].toISOString().slice(0, 10) : String(row[5]),
    lineItemQuantity: row[6],
    lineItemProductName: row[7],
    freeTastingDueDate: row[8] ?? null,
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

  const response = FREE_TASTINGS_CONTRACT.encodeResponse(rows);
  await page.route(`**${FREE_TASTINGS_CONTRACT.path}`, (route) =>
    route.fulfill({ status: response.status, headers: response.headers, body: response.body }),
  );
  await page.goto("/#free-tastings");
  if (rows.length === 0) {
    await expect(page.locator("#free-tastings-view [data-empty-state]")).toHaveText(
      "No Free Tastings are available.",
    );
  } else {
    await expect(
      page
        .getByRole("table", { name: "Free Tasting Order Lines for the current planning range" })
        .getByRole("row"),
    ).toHaveCount(rows.length + 1);
  }
});
