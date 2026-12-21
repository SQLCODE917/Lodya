import { expect, test } from "@playwright/test";

import {
  FETCH_ORDERS_CONTRACT,
  HEALTHY_MEALS_CONTRACT,
  FREE_TASTINGS_CONTRACT,
  ORDER_LEDGER_CONTRACT,
  SCHEDULE_DISCOVERY_CONTRACT,
  buildOrderSeed,
} from "../../../../packages/core/dist/index.js";

const SOURCE_ROWS = [
  {
    sourceRow: 2,
    orderNumber: "1001",
    customerEmail: "customer@example.test",
    firstName: "Test",
    lastName: "Customer",
    billingAddress: "Billing address",
    shippingAddress: null,
    phone: "555-0100",
    lineItemQuantity: 2,
    lineItemProductName: "Meal package",
    lineItemSku: "MEAL-SKU",
    freeTastingDeliveryDate: "2026-01-02",
    deliveryDayNextWeek: "Monday",
    healthyMealsDeliveryDate: null,
    createdOn: "2026-01-01T12:00:00.000Z",
    recurringDeliveryAddress: "Delivery address",
    recurringCustomerName: "Recipient",
    healthyMealsNote: "Keep cold",
    freeTastingDueDate: "1/2/2026",
  },
];

test("renders the seeded Order Ledger as a read-only semantic table", async ({ page }) => {
  const response = ORDER_LEDGER_CONTRACT.encodeResponse(buildOrderSeed(SOURCE_ROWS));
  await page.route(`**${ORDER_LEDGER_CONTRACT.path}`, (route) =>
    route.fulfill({ status: response.status, headers: response.headers, body: response.body }),
  );

  await page.goto("/#orders");

  const table = page.getByRole("table", {
    name: "Orders and Order Lines in ledger order",
  });
  await expect(table).toBeVisible();
  await expect(table.getByRole("row")).toHaveCount(2);
  await expect(table).toContainText("Keep cold");
  await expect(table).toContainText("1/2/2026");
  await expect(page.getByRole("heading", { name: "Order Ledger" })).toBeVisible();
  await expect(page.locator("#order-ledger-view form")).toHaveCount(0);
  await expect(page.locator("#order-ledger-view button")).toHaveCount(0);
});

test("syncs once from any landing section with global progress, lazy ledger and dependent refreshes", async ({
  page,
}) => {
  let calls = 0;
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const orders = buildOrderSeed(SOURCE_ROWS);
  let ledgerReads = 0;
  let discoveryReads = 0;
  await page.route(`**${ORDER_LEDGER_CONTRACT.path}`, (route) => {
    ledgerReads++;
    return route.fulfill(ORDER_LEDGER_CONTRACT.encodeResponse(orders));
  });
  await page.route(`**${SCHEDULE_DISCOVERY_CONTRACT.path}`, (route) => {
    discoveryReads++;
    return route.continue();
  });
  let meals = 0;
  let tastings = 0;
  await page.route(`**${HEALTHY_MEALS_CONTRACT.path}`, (route) => {
    meals++;
    return route.fulfill(HEALTHY_MEALS_CONTRACT.encodeResponse([]));
  });
  await page.route(`**${FREE_TASTINGS_CONTRACT.path}`, (route) => {
    tastings++;
    return route.fulfill(FREE_TASTINGS_CONTRACT.encodeResponse([]));
  });
  await page.route(`**${FETCH_ORDERS_CONTRACT.path}`, async (route) => {
    calls++;
    expect(route.request().method()).toBe("POST");
    expect(route.request().postDataJSON()).toEqual({});
    await gate;
    await route.fulfill(
      FETCH_ORDERS_CONTRACT.encodeResponse({
        pages: 1,
        added: calls === 1 ? 1 : 0,
        existing: calls === 1 ? 0 : 1,
        testOrders: 2,
        warnings: calls === 1 ? ["Corrected delivery date"] : [],
        errors: [],
      }),
    );
  });
  await page.goto("/#recipes");
  const status = page.locator("#order-fetch-status");
  const progress = page.getByRole("progressbar", { name: "Fetching orders from Squarespace…" });
  await expect(progress).toBeVisible();
  await expect(progress).toHaveJSProperty("position", -1);
  await expect(page.getByRole("button", { name: /Fetch orders|Retry order sync/ })).toHaveCount(0);
  await page.getByRole("link", { name: "Service Scheduling" }).click();
  await expect(progress).toBeVisible();
  await expect.poll(() => discoveryReads).toBe(1);
  expect(ledgerReads).toBe(0);
  expect(calls).toBe(1);
  release();
  await expect(status).toContainText("1 order added");
  await expect(progress).toBeHidden();
  await expect.poll(() => discoveryReads).toBe(2);
  expect(ledgerReads).toBe(0);
  await page.getByRole("link", { name: "Orders" }).click();
  await expect(page.getByRole("table")).toContainText("1001");
  expect(ledgerReads).toBe(1);
  expect(calls).toBe(1);
  await page.getByText("1 warning", { exact: true }).click();
  await expect(page.getByText("Corrected delivery date")).toBeVisible();
  await page.getByRole("link", { name: "Healthy Meals" }).click();
  await expect.poll(() => meals).toBe(2);
  await page.getByRole("link", { name: "Free Tastings" }).click();
  await expect.poll(() => tastings).toBe(2);
  await page.getByRole("link", { name: "Orders" }).click();
  expect(calls).toBe(1);
  await page.reload();
  await expect(status).toContainText("No new orders");
  expect(calls).toBe(2);
  await expect(page.getByRole("row")).toHaveCount(2);
  await expect(page.getByText("Corrected delivery date")).toHaveCount(0);
});

test("shows partial results, retains rows on a failed refresh and allows retry", async ({
  page,
}) => {
  let attempt = 0;
  await page.route(`**${ORDER_LEDGER_CONTRACT.path}`, (route) =>
    attempt === 2
      ? route.abort()
      : route.fulfill(
          ORDER_LEDGER_CONTRACT.encodeResponse(buildOrderSeed(attempt ? SOURCE_ROWS : [])),
        ),
  );
  await page.route(`**${FETCH_ORDERS_CONTRACT.path}`, (route) => {
    attempt++;
    return attempt === 2
      ? route.abort()
      : route.fulfill(
          FETCH_ORDERS_CONTRACT.encodeResponse({
            pages: 1,
            added: 1,
            existing: 0,
            testOrders: 0,
            errors: ["response 1 result[2]: id"],
            warnings: [],
            failure: "Squarespace HTTP 503 on page 2",
          }),
        );
  });
  await page.goto("/#orders");
  const button = page.getByRole("button", { name: "Retry order sync" });
  const status = page.locator("#order-fetch-status");
  await expect(status).toContainText("Squarespace HTTP 503 on page 2");
  await expect(page.getByRole("progressbar")).toBeHidden();
  await expect(button).toBeEnabled();
  await expect(status).toContainText("1 order added");
  await expect(page.getByRole("table")).toContainText("1001");
  await page.getByText("1 error", { exact: true }).click();
  await expect(page.getByText("response 1 result[2]: id")).toBeVisible();
  await button.focus();
  await page.keyboard.press("Enter");
  await expect(status).toContainText("Could not refresh");
  await expect(page.getByRole("progressbar")).toBeHidden();
  await expect(page.getByRole("table")).toContainText("1001");
  await expect(button).toBeEnabled();
});

test("a failed startup sync keeps local orders available and coalesces retry clicks", async ({
  page,
}) => {
  let calls = 0;
  let done!: () => void;
  const gate = new Promise<void>((resolve) => {
    done = resolve;
  });
  await page.route(`**${FETCH_ORDERS_CONTRACT.path}`, async (route) => {
    if (++calls === 1) return route.abort();
    await gate;
    await route.fulfill(
      FETCH_ORDERS_CONTRACT.encodeResponse({
        pages: 1,
        added: 0,
        existing: 1,
        testOrders: 0,
        warnings: [],
        errors: [],
      }),
    );
  });
  await page.route(`**${ORDER_LEDGER_CONTRACT.path}`, (route) =>
    route.fulfill(ORDER_LEDGER_CONTRACT.encodeResponse(buildOrderSeed(SOURCE_ROWS))),
  );
  await page.goto("/#production-list");
  const status = page.locator("#order-fetch-status");
  await expect(status).toContainText("Could not confirm");
  await page.getByRole("link", { name: "Orders" }).click();
  await expect(page.getByRole("table")).toContainText("1001");
  const retry = page.getByRole("button", { name: "Retry order sync" });
  await retry.click({ clickCount: 10 });
  await expect(page.getByRole("progressbar")).toBeVisible();
  await expect.poll(() => calls).toBe(2);
  done();
  await expect(status).toContainText("No new orders");
  await expect(retry).toHaveCount(0);
  expect(calls).toBe(2);
});
