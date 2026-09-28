import { access } from "node:fs/promises";
import { resolve } from "node:path";

import { expect, test } from "@playwright/test";

import { readOrderSheet } from "../../../../apps/backend/dist/workbook/read-order-sheet.js";
import { ORDER_LEDGER_CONTRACT, buildOrderSeed } from "../../../../packages/core/dist/index.js";

test("renders the private Workbook Order Ledger without tracked customer values", async ({
  page,
}) => {
  const workbookPath = resolve(".local/seed/lodya-workbook.xlsx");
  await access(workbookPath);
  const orders = buildOrderSeed(await readOrderSheet(workbookPath));
  const response = ORDER_LEDGER_CONTRACT.encodeResponse(orders);
  await page.route(`**${ORDER_LEDGER_CONTRACT.path}`, (route) =>
    route.fulfill({ status: response.status, headers: response.headers, body: response.body }),
  );

  await page.goto("/#orders");

  const table = page.getByRole("table", {
    name: "Imported Orders and Order Lines in Workbook source order",
  });
  await expect(table.getByRole("row")).toHaveCount(623);
  await expect(table.locator("tbody tr").first()).toBeVisible();
});
