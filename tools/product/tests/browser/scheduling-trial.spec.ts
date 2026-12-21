import { expect, test, type Page } from "@playwright/test";
import {
  SERVICE_PREVIEW_CONTRACT,
  type ScheduleLine,
} from "../../../../packages/core/dist/index.js";

const date = "2027-01-08";
function line(lineId: number, confirmed = false): ScheduleLine {
  return {
    lineId,
    orderNumber: `TEST-${lineId}`,
    sku: `SKU-${lineId}`,
    productName: "Meal",
    quantity: 1,
    purchase: { kind: "unknown" },
    orderName: "Test Buyer",
    schedule: confirmed
      ? {
          lineId,
          customerId: String(lineId),
          firstServiceDate: date,
          deliveryAllowance: 3,
          skippedDates: [],
          revision: 1,
        }
      : null,
    unresolved: confirmed ? null : "Recipient and entitlement unconfirmed",
  };
}
async function showLines(page: Page, lines: ScheduleLine[]) {
  await page.route(`**${SERVICE_PREVIEW_CONTRACT.path}`, (route) =>
    route.fulfill(
      SERVICE_PREVIEW_CONTRACT.encodeResponse({
        outcome: "ready",
        preview: {
          lines,
          demand: [],
          customers: [
            { customerId: "2", displayName: "River" },
            { customerId: "3", displayName: "Lake" },
          ],
        },
      }),
    ),
  );
  await page.goto("/#service-scheduling");
}

test("finds a last-page unknown package and a scheduled recipient across 5,302 lines", async ({
  page,
}) => {
  const lines = Array.from({ length: 5301 }, (_, i) => ({
    ...line(i + 2, i === 0),
    ...(i < 50 ? { sku: "BATCH-1234-TEST-5303" } : {}),
  }));
  lines.push({ ...line(5303), sku: "UNKNOWN-À", productName: "Unclassified package" });
  await showLines(page, lines);
  const search = page.getByRole("searchbox", { name: "Find orders" });
  const filter = page.getByLabel("Schedule status");
  const select = page.getByLabel("Order Line", { exact: true });
  const unresolved = page.getByRole("table", { name: "Unresolved Order Lines" });
  await expect(page.getByText("1–25 of 5302")).toBeVisible();
  await expect(select.locator("option")).toHaveCount(26);
  await expect(unresolved.locator("tbody tr")).toHaveCount(24);
  await page.getByRole("button", { name: "Next lines" }).click();
  await expect(page.getByText("26–50 of 5302")).toBeVisible();
  await filter.selectOption("review");
  await search.fill("TEST-5303");
  await expect(select.locator("option").nth(1)).toHaveAttribute("value", "5303");
  await search.fill("1234");
  await expect(select.locator("option").nth(1)).toHaveAttribute("value", "1234");
  await search.fill(" unknown-à ");
  await expect(unresolved).toContainText("Unclassified package");
  await expect(select.locator("option")).toHaveCount(2);
  await select.selectOption("5303");
  await page.getByLabel("Confirmed deliveries").fill("7");
  await search.fill("not-present");
  await expect(page.getByText("No matching lines")).toBeVisible();
  await expect(page.getByLabel("Confirmed deliveries")).toHaveValue("7");
  await search.fill("TEST-5303");
  await expect(unresolved).toContainText("UNKNOWN-À");
  await search.fill("River");
  await filter.selectOption("confirmed");
  await expect(select.getByRole("option", { name: /TEST-2 ·/ })).toHaveCount(1);
  await select.selectOption("2");
  await expect(page.getByLabel("Confirmed deliveries")).toHaveValue("3");
  await page.getByText("Soup menu preview", { exact: true }).click();
  await expect(page.getByLabel("Menu Order Line", { exact: true }).locator("option")).toHaveCount(
    2,
  );
});

test("uses verified package days without guessing ambiguous allocations or counting a payment", async ({
  page,
}) => {
  await showLines(page, [
    { ...line(2), purchase: { kind: "fixed", days: 30 } },
    { ...line(3), quantity: 7, purchase: { kind: "quantity", days: 7 } },
    { ...line(6), quantity: 7 },
    { ...line(4), quantity: 10, purchase: { kind: "ambiguous" } },
    {
      ...line(5),
      purchase: { kind: "payment" },
      unresolved: "Balance payments grant no additional deliveries.",
    },
  ]);
  const select = page.getByLabel("Order Line", { exact: true });
  const count = page.getByLabel("Confirmed deliveries");
  await select.selectOption("2");
  await expect(count).not.toBeEditable();
  await expect(page.getByLabel("First Service Date")).toHaveValue("");
  await expect(count).toHaveValue("30");
  await select.selectOption("3");
  await expect(count).not.toBeEditable();
  await expect(count).toHaveValue("7");
  await select.selectOption("6");
  await expect(count).toBeEditable();
  await expect(count).toHaveValue("");
  await select.selectOption("4");
  await expect(count).toHaveValue("");
  await expect(count).toBeEditable();
  await page.getByLabel("Recipient", { exact: true }).selectOption("2");
  await page.getByLabel("First Service Date").fill(date);
  await count.fill("12");
  await expect(page.getByLabel("I confirmed the total days for this recipient")).toHaveJSProperty(
    "required",
    true,
  );
  await select.selectOption("5");
  await expect(page.getByRole("button", { name: "Save schedule" })).toBeDisabled();
});
