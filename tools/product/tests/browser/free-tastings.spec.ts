import { expect, test } from "@playwright/test";

import {
  FREE_TASTINGS_CONTRACT,
  deriveFreeTastings,
  seedWorkbook,
  workbookOrder,
  type FreeTastingRow,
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
  shippingAddress: null,
  phone: "555-0100",
  lineItemQuantity: 1,
  lineItemProductName: "Tasting",
  lineItemSku: "ACTIVE",
  freeTastingDeliveryDate: "2026-01-01",
  deliveryDayNextWeek: null,
  healthyMealsDeliveryDate: null,
  createdOn: "2025-12-01T00:00:00.000Z",
  recurringDeliveryAddress: "Recurring",
  recurringCustomerName: null,
  healthyMealsNote: null,
  freeTastingDueDate: null,
  ...values,
});

async function seededRows(
  orderRows: readonly OrderSourceRow[],
): Promise<readonly FreeTastingRow[]> {
  let seed: WorkbookSeed | undefined;
  await seedWorkbook(
    [],
    {
      freeTastingSkus: ["ACTIVE", "INACTIVE"],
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
  if (seed === undefined) throw new Error("Workbook Seed did not create Free Tasting records.");
  return deriveFreeTastings(
    { hasOrders: () => seed.orders.length > 0, candidates: () => seed.orders.map(workbookOrder) },
    { load: () => seed.settings },
  );
}

test("renders only the active SKU on both Free Tasting delivery date boundaries", async ({
  page,
}) => {
  const rows = await seededRows([
    source({ sourceRow: 2, orderNumber: "100", freeTastingDeliveryDate: "2026-01-01" }),
    source({ sourceRow: 3, orderNumber: "101", freeTastingDeliveryDate: "2026-01-02" }),
    source({ sourceRow: 4, orderNumber: "102", lineItemSku: "INACTIVE" }),
  ]);
  const response = FREE_TASTINGS_CONTRACT.encodeResponse(rows);
  await page.route(`**${FREE_TASTINGS_CONTRACT.path}`, (route) =>
    route.fulfill({ status: response.status, headers: response.headers, body: response.body }),
  );

  await page.goto("/#free-tastings");
  const table = page.getByRole("table", {
    name: "Free Tasting Order Lines for the current planning range",
  });
  await expect(table.getByRole("row")).toHaveCount(3);
  await expect(table).toContainText("100");
  await expect(table).toContainText("101");
  await expect(table).not.toContainText("102");
});

test("renders an empty Free Tastings state", async ({ page }) => {
  const response = FREE_TASTINGS_CONTRACT.encodeResponse([]);
  await page.route(`**${FREE_TASTINGS_CONTRACT.path}`, (route) =>
    route.fulfill({ status: response.status, headers: response.headers, body: response.body }),
  );
  await page.goto("/#free-tastings");
  await expect(page.locator("#free-tastings-view [data-empty-state]")).toHaveText(
    "No Free Tastings are available.",
  );
  await expect(page.locator("#free-tastings-view table")).toHaveCount(0);
});
