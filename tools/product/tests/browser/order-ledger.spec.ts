import { expect, test } from "@playwright/test";

import {
  FETCH_ORDERS_CONTRACT,
  HEALTHY_MEALS_CONTRACT,
  FREE_TASTINGS_CONTRACT,
  ORDER_LEDGER_CONTRACT,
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

test("fetches once by keyboard, refreshes the ledger and dependent views, and reports repeats", async ({
  page,
}) => {
  let calls = 0;
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const orders = buildOrderSeed(SOURCE_ROWS);
  await page.route(`**${ORDER_LEDGER_CONTRACT.path}`, (route) =>
    route.fulfill(ORDER_LEDGER_CONTRACT.encodeResponse(calls ? orders : [])),
  );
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
  await page.goto("/#orders");
  const button = page.getByRole("button", { name: "Fetch orders from Squarespace" });
  const status = page.locator("#order-fetch-status");
  const progress = page.getByRole("progressbar", { name: "Fetching orders from Squarespace…" });
  await expect(button).toBeEnabled();
  await expect(progress).toBeHidden();
  await button.focus();
  await page.keyboard.press("Enter");
  await expect(button).toBeDisabled();
  await expect(status).toContainText("Fetching");
  await expect(progress).toBeVisible();
  await expect(progress).toHaveJSProperty("position", -1);
  await page.keyboard.press("Enter");
  const box = await button.boundingBox();
  if (!box) throw new Error("Fetch button is missing");
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2, { clickCount: 10 });
  release();
  await expect(status).toContainText("1 order added");
  await expect(page.getByRole("progressbar")).toBeHidden();
  await expect(button).toBeEnabled();
  await expect(page.getByRole("table")).toContainText("1001");
  expect(calls).toBe(1);
  await page.getByText("1 warning", { exact: true }).click();
  await expect(page.getByText("Corrected delivery date")).toBeVisible();
  await page.getByRole("link", { name: "Healthy Meals" }).click();
  await expect.poll(() => meals).toBe(2);
  await page.getByRole("link", { name: "Free Tastings" }).click();
  await expect.poll(() => tastings).toBe(2);
  await page.getByRole("link", { name: "Orders" }).click();
  await button.click();
  await expect(status).toContainText("No new orders");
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
  const button = page.getByRole("button", { name: "Fetch orders from Squarespace" });
  await button.click();
  const status = page.locator("#order-fetch-status");
  await expect(status).toContainText("Squarespace HTTP 503 on page 2");
  await expect(page.getByRole("progressbar")).toBeHidden();
  await expect(button).toBeEnabled();
  await expect(status).toContainText("1 order added");
  await expect(page.getByRole("table")).toContainText("1001");
  await page.getByText("1 error", { exact: true }).click();
  await expect(page.getByText("response 1 result[2]: id")).toBeVisible();
  await button.click();
  await expect(status).toContainText("Could not refresh");
  await expect(page.getByRole("progressbar")).toBeHidden();
  await expect(page.getByRole("table")).toContainText("1001");
  await expect(button).toBeEnabled();
});
