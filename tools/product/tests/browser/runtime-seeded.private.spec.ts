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

  await page.goto("/#week", { waitUntil: "networkidle" });

  await page.getByRole("button", { name: "Plan", exact: true }).click();
  await expect(page.locator("[data-plan-result]")).toContainText("not implemented");
  await page.getByRole("link", { name: "Production List", exact: true }).click();
  await expect(page.getByRole("heading", { name: "No approved menu" })).toBeVisible();
  await expect(page.locator("#customer-menus table,#production-list table")).toHaveCount(0);
  for (const [fragment, view] of [
    ["recipes", "recipe-catalog-view"],

    ["orders", "order-ledger-view"],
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
