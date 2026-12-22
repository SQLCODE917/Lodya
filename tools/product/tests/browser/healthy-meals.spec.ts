import { expect, test } from "@playwright/test";

import {
  HEALTHY_MEALS_CONTRACT,
  deriveHealthyMeals,
  seedWorkbook,
  workbookOrder,
  type HealthyMealRow,
  type OrderSourceRow,
  type WorkbookSeed,
} from "../../../../packages/core/dist/index.js";

const source = (values: Partial<OrderSourceRow> = {}): OrderSourceRow => ({
  sourceRow: 2,
  orderNumber: "100",
  customerEmail: "customer@example.test",
  firstName: "First",
  lastName: "Customer",
  billingAddress: "Billing",
  shippingAddress: "Shipping",
  phone: "555-0100",
  lineItemQuantity: 1,
  lineItemProductName: "Meal",
  lineItemSku: "HEALTHY",
  freeTastingDeliveryDate: null,
  deliveryDayNextWeek: null,
  healthyMealsDeliveryDate: null,
  createdOn: "2026-01-01T12:00:00.000Z",
  recurringDeliveryAddress: null,
  recurringCustomerName: null,
  healthyMealsNote: null,
  freeTastingDueDate: null,
  ...values,
});

async function seededRows(
  orderRows: readonly OrderSourceRow[],
): Promise<readonly HealthyMealRow[]> {
  let seed: WorkbookSeed | undefined;
  await seedWorkbook(
    [],
    {
      freeTastingSkus: ["FREE"],
      oneDayTastingSkus: ["ONE"],
      healthyMealSkus: ["HEALTHY"],
      planningDateFrom: "2026-01-01",
      planningDateTo: "2026-01-02",
    },
    orderRows,
    [],
    [],
    {
      initialize: (value) => {
        seed = value;
      },
    },
  );
  if (seed === undefined) throw new Error("Workbook Seed did not create Healthy Meal records.");
  return deriveHealthyMeals(
    { hasOrders: () => seed.orders.length > 0, candidates: () => seed.orders.map(workbookOrder) },
    { load: () => seed.settings },
  );
}

test("renders exact SKU matches on both planning date boundaries", async ({ page }) => {
  const rows = await seededRows([
    source({ sourceRow: 2, orderNumber: "100", createdOn: "2026-01-01T23:59:00.000Z" }),
    source({ sourceRow: 3, orderNumber: "101", createdOn: "2026-01-02T23:59:00.000Z" }),
    source({ sourceRow: 4, orderNumber: "102", lineItemSku: "healthy" }),
  ]);
  const response = HEALTHY_MEALS_CONTRACT.encodeResponse(rows);
  await page.route(`**${HEALTHY_MEALS_CONTRACT.path}`, (route) =>
    route.fulfill({ status: response.status, headers: response.headers, body: response.body }),
  );

  await page.goto("/#healthy-meals");
  const table = page.getByRole("table", {
    name: "Healthy Meal Order Lines for the current planning range",
  });
  await expect(table.getByRole("row")).toHaveCount(3);
  await expect(table).toContainText("100");
  await expect(table).toContainText("101");
  await expect(table).not.toContainText("102");
});

test("renders an empty Healthy Meals state", async ({ page }) => {
  const response = HEALTHY_MEALS_CONTRACT.encodeResponse([]);
  await page.route(`**${HEALTHY_MEALS_CONTRACT.path}`, (route) =>
    route.fulfill({ status: response.status, headers: response.headers, body: response.body }),
  );
  await page.goto("/#healthy-meals");
  await expect(page.locator("#healthy-meals-view [data-empty-state]")).toHaveText(
    "No Healthy Meal Orders are available.",
  );
  await expect(page.locator("#healthy-meals-view table")).toHaveCount(0);
});
