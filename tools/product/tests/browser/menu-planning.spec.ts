import { expect, test } from "@playwright/test";

test("retired pages return to Weekly schedule and Plan never supplies sample data", async ({
  page,
}) => {
  const paths: string[] = [];
  page.on("request", (request) => paths.push(new URL(request.url()).pathname));
  for (const fragment of ["status", "service-scheduling", "menu-assignments"]) {
    await page.goto(`/#${fragment}`);
    await expect(page).toHaveURL(/#week$/);
  }
  await expect(
    page.locator("#status, #service-scheduling, #menu-assignments, [id*=soup]"),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Plan", exact: true }).click();
  await expect(page).toHaveURL(/#customer-menus$/);
  await expect(page.locator("[data-plan-result]")).toHaveText(
    "Menu planning is not implemented. No draft was created.",
  );
  await page.getByRole("link", { name: "Production List", exact: true }).click();
  await expect(page.getByRole("heading", { name: "No approved menu" })).toBeVisible();
  await expect(page.locator("#customer-menus table,#production-list table")).toHaveCount(0);
  expect(
    paths.filter((path) =>
      /^\/api\/(status|.*soup|menu-positions|customer-menus|production-list)/.test(path),
    ),
  ).toEqual([]);
});

test("renders every empty workflow without unexpected browser or API errors", async ({ page }) => {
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

  await page.goto("/");
  await expect(page.locator("#week [data-week-grid]")).toContainText(
    "No scheduled deliveries this week.",
  );
  await page.getByRole("link", { name: "Orders", exact: true }).click();
  await expect(page.locator("#order-ledger-view [data-empty-state]")).toBeVisible();
  for (const section of ["recipes", "healthy-meals", "free-tastings"]) {
    await page.locator(`a[href="#${section}"]`).click();
    await expect(page.locator(`#${section} [data-empty-state]`)).toBeVisible();
    await expect(page.locator(`#${section} [data-empty-state]`)).toHaveCount(1);
  }
  await expect(page.locator("#customer-days")).toHaveCount(0);
  await expect(page.getByRole("alert")).toHaveCount(0);
  expect(responseErrors).toEqual([]);
  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
});

test("Plan waits for saved demand and stays unavailable when the week fails to load", async ({
  page,
}) => {
  await page.goto("/#week");
  const plan = page.locator("[data-plan]");
  await expect(plan).toBeEnabled();
  await page.route("**/api/dated-demand", (route) => route.abort());
  await page.getByRole("button", { name: "Next week" }).click();
  await expect(page.locator("[data-week-message]")).toContainText("Could not load the week");
  await expect(plan).toBeDisabled();
});
