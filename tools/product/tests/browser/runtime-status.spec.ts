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

  await page.goto("/");

  await expect(page.getByRole("heading", { name: "Lodya" })).toBeVisible();
  await expect(page.getByRole("status")).toHaveText("ready; sqlite");
  await expect(page.getByRole("status")).toHaveAttribute("data-state", "ready");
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

  await page.goto("/");

  await expect(page.getByRole("status")).toHaveText("Unavailable");
  await expect(page.getByRole("status")).toHaveAttribute("data-state", "unavailable");
});

test("renders unavailable after a network failure", async ({ page }) => {
  await page.route(`**${RUNTIME_STATUS_CONTRACT.path}`, (route) => route.abort("failed"));

  await page.goto("/");

  await expect(page.getByRole("status")).toHaveText("Unavailable");
  await expect(page.getByRole("status")).toHaveAttribute("data-state", "unavailable");
});

test("renders status from the unmocked production endpoint", async ({ page }) => {
  await page.goto("/");

  await expect(page.getByRole("status")).toHaveText("ready; sqlite");
  await expect(page.getByRole("status")).toHaveAttribute("data-state", "ready");
});
