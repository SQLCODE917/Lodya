import { access } from "node:fs/promises";
import { resolve } from "node:path";

import { expect, test } from "@playwright/test";

import { readCustomerDaysSheet } from "../../../../apps/backend/dist/workbook/read-customer-days-sheet.js";
import {
  LIST_CUSTOMERS_CONTRACT,
  buildCustomerSeed,
} from "../../../../packages/core/dist/index.js";

test("renders private Workbook Customers without tracked Customer values", async ({ page }) => {
  const workbookPath = resolve(".local/seed/lodya-workbook.xlsx");
  await access(workbookPath);
  const customers = buildCustomerSeed(await readCustomerDaysSheet(workbookPath));
  const response = LIST_CUSTOMERS_CONTRACT.encodeResponse(customers);
  await page.route(`**${LIST_CUSTOMERS_CONTRACT.path}`, (route) =>
    route.fulfill({ status: response.status, headers: response.headers, body: response.body }),
  );

  await page.goto("/#customer-days");

  const table = page.getByRole("table", { name: "Customer Meal Plan Days" });
  await expect(table.getByRole("row")).toHaveCount(customers.length + 1);
  await expect(table.locator("tbody tr").first()).toBeVisible();
});
