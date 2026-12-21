import { expect, test } from "@playwright/test";

import { RUNTIME_STATUS, RUNTIME_STATUS_CONTRACT } from "../../../../packages/core/dist/index.js";

test("renders a Core-encoded mocked runtime status", async ({ page }) => {
  const response = RUNTIME_STATUS_CONTRACT.encodeResponse(RUNTIME_STATUS);
  let requestMethod: string | undefined;
  let acceptHeader: string | undefined;
  await page.route(`**${RUNTIME_STATUS_CONTRACT.path}`, async (route) => {
    requestMethod = route.request().method();
    acceptHeader = route.request().headers().accept;
    await route.fulfill({
      status: response.status,
      headers: response.headers,
      body: response.body,
    });
  });

  await page.goto("/#status");

  await expect(page.getByRole("heading", { name: "Lodya" })).toBeVisible();
  await expect(page.locator("#runtime-status")).toHaveText("ready; sqlite; present");
  await expect(page.locator("#runtime-status")).toHaveAttribute("data-state", "ready");
  expect(requestMethod).toBe(RUNTIME_STATUS_CONTRACT.method);
  expect(acceptHeader).toBe("application/json");
});

test("renders unavailable after a malformed mocked response", async ({ page }) => {
  const response = RUNTIME_STATUS_CONTRACT.encodeResponse(RUNTIME_STATUS);
  await page.route(`**${RUNTIME_STATUS_CONTRACT.path}`, async (route) => {
    await route.fulfill({
      status: response.status,
      headers: response.headers,
      body: "{",
    });
  });

  await page.goto("/#status");

  await expect(page.locator("#runtime-status")).toHaveText("Unavailable");
  await expect(page.locator("#runtime-status")).toHaveAttribute("data-state", "unavailable");
});

test("renders unavailable after a network failure", async ({ page }) => {
  await page.route(`**${RUNTIME_STATUS_CONTRACT.path}`, (route) => route.abort("failed"));

  await page.goto("/#status");

  await expect(page.locator("#runtime-status")).toHaveText("Unavailable");
  await expect(page.locator("#runtime-status")).toHaveAttribute("data-state", "unavailable");
});

test("renders status from the unmocked production endpoint", async ({ page }) => {
  await page.goto("/#status");

  await expect(page.locator("#runtime-status")).toHaveText("ready; sqlite; empty");
  await expect(page.locator("#runtime-status")).toHaveAttribute("data-state", "ready");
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
  for (const section of [
    "recipes",
    "menu-assignments",
    "customer-menus",
    "production-list",
    "healthy-meals",
    "free-tastings",
  ]) {
    await expect(page.locator(`#${section} [data-empty-state]`)).toHaveCount(1);
  }
  await expect(page.locator("#customer-days")).toHaveCount(0);
  await expect(page.getByRole("alert")).toHaveCount(0);
  expect(responseErrors).toEqual([]);
  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
});
