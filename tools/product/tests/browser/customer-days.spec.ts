import { expect, test } from "@playwright/test";

import {
  LIST_CUSTOMERS_CONTRACT,
  UPDATE_CUSTOMER_CONTRACT,
  seedWorkbook,
  type Customer,
  type CustomerDays,
} from "../../../../packages/core/dist/index.js";

const blankDays: CustomerDays = {
  monday: null,
  tuesday: null,
  wednesday: null,
  thursday: null,
  friday: null,
  saturday: null,
  sunday: null,
  nextMonday: null,
};

async function seededCustomers(): Promise<readonly Customer[]> {
  let customers: readonly Customer[] | undefined;
  await seedWorkbook(
    [
      {
        sourceRow: 2,
        chineseDishName: "Test",
        rawIngredient: null,
        rawAmount: null,
        cookedIngredient: null,
        cookedAmount: null,
        chineseNote: null,
        englishDishName: "Test",
        englishRawIngredient: null,
        englishAmount: null,
        englishNote: null,
      },
    ],
    {
      freeTastingSkus: ["FREE"],
      oneDayTastingSkus: ["ONE"],
      healthyMealSkus: ["HEALTHY"],
      planningDateFrom: "2026-01-01",
      planningDateTo: "2026-01-07",
    },
    [],
    [
      { sourceRow: 2, displayName: "Same Customer", days: { ...blankDays, monday: 1, friday: 9 } },
      { sourceRow: 3, displayName: "Same Customer", days: { ...blankDays, tuesday: 4 } },
    ],
    [],
    {
      initialize: (seed) => {
        customers = seed.customers;
      },
    },
  );
  if (customers === undefined) throw new Error("Workbook Seed did not create Customers.");
  return customers;
}

test("edits skipped and nonsequential Customer days while preserving duplicate display names", async ({
  page,
}) => {
  const customers = await seededCustomers();
  const list = LIST_CUSTOMERS_CONTRACT.encodeResponse(customers);
  let submitted: Customer | undefined;
  await page.route(`**${LIST_CUSTOMERS_CONTRACT.path}`, (route) =>
    route.fulfill({ status: list.status, headers: list.headers, body: list.body }),
  );
  await page.route(`**${UPDATE_CUSTOMER_CONTRACT.path}`, async (route) => {
    const parsed = UPDATE_CUSTOMER_CONTRACT.parseRequest({
      method: route.request().method(),
      path: new URL(route.request().url()).pathname,
      headers: route.request().headers(),
      body: route.request().postData() ?? "",
    });
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    submitted = parsed.value.record;
    const response = UPDATE_CUSTOMER_CONTRACT.encodeResponse({
      outcome: "completed",
      sequence: parsed.value.sequence,
      result: {
        outcome: "updated",
        customer: parsed.value.record,
      },
    });
    await route.fulfill({
      status: response.status,
      headers: response.headers,
      body: response.body,
    });
  });

  await page.goto("/#customer-days");
  const table = page.getByRole("table", { name: "Customer Meal Plan Days" });
  await expect(table.getByRole("row")).toHaveCount(3);
  await expect(table.locator('[data-field-key="displayName"]')).toHaveCount(2);
  await expect(table.getByRole("button")).toHaveCount(0);
  const firstRow = table.locator("tbody tr").first();
  await firstRow.locator('[data-field-key="monday"]').click();
  const monday = firstRow.getByRole("textbox", { name: "Monday for Same Customer", exact: true });
  await monday.fill("");
  await monday.press("Tab");
  const tuesday = firstRow.getByRole("textbox", { name: "Tuesday for Same Customer", exact: true });
  await tuesday.fill("14");
  await tuesday.press("Enter");
  await page.getByRole("heading", { name: "Customer Meal Plan Days" }).click();
  await expect(page.locator("#customer-days-view [data-edit-message]")).toHaveText(
    "All changes saved.",
  );
  expect(submitted).toMatchObject({
    customerId: "customer:2",
    days: { monday: null, tuesday: 14, friday: 9 },
  });
  const accepted = submitted;
  await firstRow.locator('[data-field-key="monday"]').click();
  await monday.fill("0");
  await monday.press("Enter");
  await expect(monday).toHaveAttribute("aria-invalid", "true");
  expect(submitted).toBe(accepted);
  await monday.press("Escape");
  await expect(monday).toHaveValue("");
  for (const [field, value] of Object.entries({
    displayName: "Updated Customer",
    wednesday: "6",
    thursday: "8",
    friday: "10",
    saturday: "12",
    sunday: "14",
    nextMonday: "16",
  })) {
    const cell = firstRow.locator(`[data-field-key="${field}"]`);
    await cell.click();
    const input = cell.locator("input");
    await input.fill(value);
    await input.press("Enter");
    await expect(page.locator("#customer-days-view [data-edit-message]")).toHaveText(
      "All changes saved.",
    );
  }
  expect(submitted).toMatchObject({
    customerId: "customer:2",
    displayName: "Updated Customer",
    days: {
      monday: null,
      tuesday: 14,
      wednesday: 6,
      thursday: 8,
      friday: 10,
      saturday: 12,
      sunday: 14,
      nextMonday: 16,
    },
  });
});
