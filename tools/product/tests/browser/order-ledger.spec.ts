import { expect, test } from "@playwright/test";

import { ORDER_LEDGER_CONTRACT, buildOrderSeed } from "../../../../packages/core/dist/index.js";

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
    name: "Imported Orders and Order Lines in Workbook source order",
  });
  await expect(table).toBeVisible();
  await expect(table.getByRole("row")).toHaveCount(2);
  await expect(table).toContainText("Keep cold");
  await expect(table).toContainText("1/2/2026");
  await expect(page.getByRole("heading", { name: "Order Ledger" })).toBeVisible();
  await expect(page.locator("#order-ledger-view form")).toHaveCount(0);
  await expect(page.locator("#order-ledger-view button")).toHaveCount(0);
});
