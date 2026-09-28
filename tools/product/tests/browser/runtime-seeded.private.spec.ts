import { expect, test } from "@playwright/test";

test("renders the complete Workbook-seeded runtime without boundary errors", async ({ page }) => {
  const responseErrors: string[] = [];
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  page.on("response", (response) => {
    if (response.status() >= 400) responseErrors.push(`${response.status()} ${response.url()}`);
  });
  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });
  page.on("pageerror", (error) => pageErrors.push(error.message));

  await page.goto("/", { waitUntil: "networkidle" });

  await expect(page.locator("#runtime-status")).toHaveText("ready; sqlite; present");
  for (const section of [
    "recipe-catalog-view",
    "editable-settings-view",
    "order-ledger-view",
    "customer-days-view",
    "menu-assignments-view",
    "customer-menus-view",
    "production-list-view",
    "healthy-meals-view",
    "free-tastings-view",
  ]) {
    await expect(
      page.locator(`#${section} table, #${section} [data-empty-state]`).first(),
    ).toBeVisible();
  }
  await expect(page.getByRole("alert")).toHaveCount(0);
  expect(responseErrors).toEqual([]);
  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
});
