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

  await page.goto("/#status", { waitUntil: "networkidle" });

  await expect(page.locator("#runtime-status")).toHaveText("ready; sqlite; present");
  for (const [fragment, view] of [
    ["recipes", "recipe-catalog-view"],
    ["settings", "editable-settings-view"],
    ["orders", "order-ledger-view"],
    ["customer-days", "customer-days-view"],
    ["menu-assignments", "menu-assignments-view"],
    ["customer-menus", "customer-menus-view"],
    ["production-list", "production-list-view"],
    ["healthy-meals", "healthy-meals-view"],
    ["free-tastings", "free-tastings-view"],
  ]) {
    await page.locator(`a[href="#${fragment}"]`).click();
    await expect(page.locator(`#${view} table, #${view} [data-empty-state]`).first()).toBeVisible();
  }
  await expect(page.getByRole("alert")).toHaveCount(0);
  expect(responseErrors).toEqual([]);
  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
});
