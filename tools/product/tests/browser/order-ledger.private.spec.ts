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
    name: "Orders and Order Lines in ledger order",
  });
  const rows = table.locator("tbody tr");
  await expect(rows.first()).toBeVisible();
  const expected = orders.flatMap((order) => order.lines.map((line) => line.sourceRow));
  expect(expected).toHaveLength(622);
  const seen: number[] = [];
  const next = page.getByRole("button", { name: "Next orders" });
  do {
    seen.push(
      ...(await rows.evaluateAll((list) =>
        list.map((row) => Number(row.getAttribute("data-ledger-line"))),
      )),
    );
    if (!(await next.isEnabled())) break;
    await next.click();
  } while (seen.length < expected.length);
  expect(seen).toEqual(expected);
  await expect(next).toBeDisabled();
  await page.getByRole("button", { name: "Previous orders" }).click();
  await expect(next).toBeEnabled();
  const search = page.getByRole("searchbox");
  const last = orders.at(-1);
  if (!last) throw Error("Missing Workbook order");
  await search.fill(last.orderNumber);
  await expect(table.locator(`[data-ledger-line="${expected.at(-1)}"]`)).toBeVisible();
  await search.clear();
  await expect(table.locator(`[data-ledger-line="${expected[0]}"]`)).toBeVisible();
});
