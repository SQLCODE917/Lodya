import { expect, test } from "@playwright/test";

import {
  FETCH_ORDERS_CONTRACT,
  SYNC_CATALOG_CONTRACT,
  HEALTHY_MEALS_CONTRACT,
  FREE_TASTINGS_CONTRACT,
  ORDER_LEDGER_CONTRACT,
  SERVICE_PREVIEW_CONTRACT,
  buildOrderSeed,
  workbookOrder,
} from "../../../../packages/core/dist/index.js";

test.beforeEach(async ({ page }) => {
  await page.route(`**${SYNC_CATALOG_CONTRACT.path}`, (route) =>
    route.fulfill(
      SYNC_CATALOG_CONTRACT.encodeResponse({
        status: "updated",
        mealSkusChanged: true,
        products: 20,
        inventory: 135,
      }),
    ),
  );
});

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

function seedPage(rows: Parameters<typeof buildOrderSeed>[0]) {
  const orders = buildOrderSeed(rows).map(workbookOrder);
  return { orders, total: orders.length, page: 0 };
}

test("renders the seeded Order Ledger as a read-only semantic table", async ({ page }) => {
  const response = ORDER_LEDGER_CONTRACT.encodeResponse(seedPage(SOURCE_ROWS));
  await page.route(`**${ORDER_LEDGER_CONTRACT.path}`, (route) =>
    route.fulfill({ status: response.status, headers: response.headers, body: response.body }),
  );

  await page.goto("/#orders");

  const table = page.getByRole("table", {
    name: "Orders and Order Lines in ledger order",
  });
  await expect(table).toBeVisible();
  await expect(table.getByRole("row")).toHaveCount(2);
  await table.getByRole("button").click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("Keep cold");
  await expect(dialog).toContainText("1/2/2026");
  await expect(dialog).toContainText("No matching store purchase");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("heading", { name: "Order Ledger" })).toBeVisible();
  await expect(page.locator("#order-ledger-view form")).toHaveCount(0);
  await expect(table.locator("input,select,textarea")).toHaveCount(0);
});

test("syncs once from any landing section with global progress, lazy ledger and dependent refreshes", async ({
  page,
}) => {
  let calls = 0;
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const orders = seedPage(SOURCE_ROWS);
  let ledgerReads = 0;
  let demandReads = 0;
  await page.route(`**${ORDER_LEDGER_CONTRACT.path}`, (route) => {
    ledgerReads++;
    return route.fulfill(ORDER_LEDGER_CONTRACT.encodeResponse(orders));
  });
  await page.route(`**${SERVICE_PREVIEW_CONTRACT.path}`, (route) => {
    demandReads++;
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
        changed: calls === 1,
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
  const progress = page.getByRole("progressbar", {
    name: "Syncing Squarespace orders, products and inventory…",
  });
  await expect(progress).toBeVisible();
  await expect(progress).toHaveJSProperty("position", -1);
  await expect(page.getByRole("button", { name: /Fetch orders|Retry sync/ })).toHaveCount(0);
  await page.getByRole("link", { name: "Weekly schedule" }).click();
  await expect(progress).toBeVisible();
  await expect.poll(() => demandReads).toBe(1);
  expect(ledgerReads).toBe(0);
  expect(calls).toBe(1);
  release();
  await expect(status).toContainText("1 order added");
  await expect(progress).toBeHidden();
  await expect.poll(() => demandReads).toBe(2);
  expect(ledgerReads).toBe(0);
  await page.getByRole("link", { name: "Orders" }).click();
  await expect(page.getByRole("table")).toContainText("1001");
  expect(ledgerReads).toBe(1);
  expect(calls).toBe(1);
  await page.getByText("1 warning", { exact: true }).click();
  await expect(page.getByText("Corrected delivery date")).toBeVisible();
  expect([meals, tastings]).toEqual([0, 0]);
  await page.getByRole("link", { name: "Healthy Meals" }).click();
  await expect.poll(() => meals).toBe(1);
  await page.getByRole("link", { name: "Free Tastings" }).click();
  await expect.poll(() => tastings).toBe(1);
  await page.getByRole("link", { name: "Orders" }).click();
  expect(calls).toBe(1);
  await page.reload();
  await expect(status).toContainText("No new orders");
  expect(calls).toBe(2);
  await expect(page.getByRole("row")).toHaveCount(2);
  expect(ledgerReads).toBe(2);
  await expect(page.getByText("Corrected delivery date")).toHaveCount(0);
});

test("shows partial results, retains rows on a failed refresh and allows retry", async ({
  page,
}) => {
  let attempt = 0;
  await page.route(`**${ORDER_LEDGER_CONTRACT.path}`, (route) =>
    attempt === 2
      ? route.abort()
      : route.fulfill(ORDER_LEDGER_CONTRACT.encodeResponse(seedPage(attempt ? SOURCE_ROWS : []))),
  );
  await page.route(`**${FETCH_ORDERS_CONTRACT.path}`, (route) => {
    attempt++;
    return attempt === 2
      ? route.abort()
      : route.fulfill(
          FETCH_ORDERS_CONTRACT.encodeResponse({
            pages: 1,
            changed: true,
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
  const button = page.getByRole("button", { name: "Retry sync" });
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
  await page.getByRole("table").getByRole("button").click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("alert")).toContainText("Unable to refresh Orders");
  await expect(dialog).toContainText("Keep cold");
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
        changed: true,
        added: 0,
        existing: 1,
        testOrders: 0,
        warnings: [],
        errors: [],
      }),
    );
  });
  await page.route(`**${ORDER_LEDGER_CONTRACT.path}`, (route) =>
    route.fulfill(ORDER_LEDGER_CONTRACT.encodeResponse(seedPage(SOURCE_ROWS))),
  );
  await page.goto("/#production-list");
  const status = page.locator("#order-fetch-status");
  await expect(status).toContainText("Could not confirm");
  await page.getByRole("link", { name: "Orders" }).click();
  await expect(page.getByRole("table")).toContainText("1001");
  const retry = page.getByRole("button", { name: "Retry sync" });
  await retry.click({ clickCount: 10 });
  await expect(retry).toBeDisabled();
  await expect(retry).toHaveAttribute("aria-busy", "true");
  await expect(page.getByRole("progressbar")).toBeVisible();
  await expect.poll(() => calls).toBe(2);
  done();
  await expect(status).toContainText("No new orders");
  await expect(retry).toHaveCount(0);
  expect(calls).toBe(2);
});

test("waits for inventory after orders settle and refreshes Healthy Meals on a catalog-only change", async ({
  page,
}) => {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let orders = 0,
    catalog = 0,
    meals = 0;
  await page.route(`**${FETCH_ORDERS_CONTRACT.path}`, (route) => {
    orders++;
    return route.fulfill(
      FETCH_ORDERS_CONTRACT.encodeResponse({
        pages: 1,
        changed: false,
        added: 0,
        existing: 0,
        testOrders: 0,
        warnings: [],
        errors: [],
      }),
    );
  });
  await page.route(`**${SYNC_CATALOG_CONTRACT.path}`, async (route) => {
    expect(route.request().postDataJSON()).toEqual({});
    catalog++;
    await gate;
    return route.fulfill(
      SYNC_CATALOG_CONTRACT.encodeResponse(
        catalog === 1
          ? { status: "cached", failure: "Squarespace HTTP 503 on page 2" }
          : { status: "updated", mealSkusChanged: true, products: 20, inventory: 135 },
      ),
    );
  });
  await page.route(`**${HEALTHY_MEALS_CONTRACT.path}`, (route) => {
    meals++;
    return route.fulfill(HEALTHY_MEALS_CONTRACT.encodeResponse([]));
  });
  await page.goto("/#healthy-meals");
  await expect.poll(() => [orders, catalog, meals]).toEqual([1, 1, 1]);
  await expect(page.getByRole("progressbar")).toBeVisible();
  await expect(page.locator("#retry-order-sync")).toBeDisabled();
  release();
  const status = page.locator("#order-fetch-status");
  await expect(status).toContainText("Using saved products and inventory.");
  await expect(status).toContainText("No new orders");
  await page.getByRole("button", { name: "Retry sync" }).click();
  await expect(status).toContainText("20 products · 135 inventory records");
  await expect.poll(() => [orders, catalog, meals]).toEqual([2, 2, 2]);
  await expect(page.getByRole("progressbar")).toBeHidden();
});

test("refreshes the visible ledger when sync matches an existing Workbook purchase without adding one", async ({
  page,
}) => {
  let linked = false;
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(`**${FETCH_ORDERS_CONTRACT.path}`, async (route) => {
    await gate;
    linked = true;
    await route.fulfill(
      FETCH_ORDERS_CONTRACT.encodeResponse({
        pages: 1,
        changed: true,
        added: 0,
        existing: 1,
        testOrders: 0,
        errors: [],
        warnings: [],
      }),
    );
  });
  await page.route(`**${ORDER_LEDGER_CONTRACT.path}`, (route) =>
    route.fulfill(
      ORDER_LEDGER_CONTRACT.encodeResponse(
        seedPage(
          SOURCE_ROWS.map((row) => ({
            ...row,
            healthyMealsDeliveryDate: linked ? "2026-01-05" : null,
          })),
        ),
      ),
    ),
  );
  await page.goto("/#orders");
  const table = page.getByRole("table");
  await expect(table).toContainText("1001");
  await page.getByRole("searchbox").fill("1001");
  await table.getByRole("button").click();
  const details = page.getByRole("dialog");
  await expect(details).not.toContainText("2026-01-05");
  release();
  await expect(page.locator("#order-fetch-status")).toContainText("No new orders");
  await expect(details).toContainText("2026-01-05");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("searchbox")).toHaveValue("1001");
  await expect(table).toContainText("2026-01-05");
});
