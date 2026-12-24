import { expect, test, type Page } from "@playwright/test";
import {
  SCHEDULE_DISCOVERY_CONTRACT,
  decideScheduleEntitlement,
  schedulePurchaseEvidence,
  type PackageRule,
  type ScheduleLine,
} from "../../../../packages/core/dist/index.js";

const date = "2027-01-08";
function line(lineId: number, confirmed = false, quantity = 1, rule?: PackageRule): ScheduleLine {
  const sku = `SKU-${lineId}`;
  return {
    lineId,
    sku,
    quantity,
    orderNumber: `TEST-${lineId}`,
    productName: "Meal",
    orderName: "Test Buyer",
    schedule: confirmed
      ? {
          lineId,
          customerId: String(lineId),
          days: [{ date, mealPlanDay: 3, skipped: false }],
          closed: false,
          revision: 1,
        }
      : null,
    entitlement: decideScheduleEntitlement(
      schedulePurchaseEvidence("squarespace", sku, quantity, new Map(rule ? [[sku, rule]] : [])),
    ),
  };
}
async function showLines(page: Page, lines: ScheduleLine[]) {
  await page.route(`**${SCHEDULE_DISCOVERY_CONTRACT.path}`, (route) => {
    const query = route.request().postDataJSON();
    const matches =
      query.search === "missing"
        ? []
        : query.status === "confirmed"
          ? lines.filter((line) => line.entitlement.status === "confirmed")
          : lines;
    return route.fulfill(
      SCHEDULE_DISCOVERY_CONTRACT.encodeResponse({
        lines: matches,
        total: matches.length,
        page: 0,
        selected: lines.find((line) => line.lineId === query.selectedLineId) ?? null,
        customers: [
          { customerId: "2", displayName: "River" },
          { customerId: "3", displayName: "Lake" },
        ],
      }),
    );
  });
  await page.goto("/#week");
  await page.getByRole("searchbox").fill("TEST");
}

test("keeps a meal day while filtering other orders", async ({ page }) => {
  await showLines(page, [line(2), line(3, true, 1, { kind: "fixed", days: 3 })]);
  await page.locator('[data-line="2"]').click();
  const day = page.getByLabel("Meal day", { exact: true });
  await day.fill("7");
  await expect(page.locator("[data-plan]")).toBeDisabled();
  await page.getByRole("searchbox").fill("missing");
  await expect(page.getByText("No matching orders.")).toBeVisible();
  await expect(day).toHaveValue("7");
  await page.getByRole("searchbox").clear();
  await page.getByLabel("Schedule status").selectOption("confirmed");
  await page.locator('[data-line="3"]').click();
  await expect(day).toHaveValue("");
  await expect(day).toHaveAttribute("max", "3");
});

test("uses verified package days without guessing ambiguous allocations or counting a payment", async ({
  page,
}) => {
  await showLines(page, [
    line(2, false, 1, { kind: "fixed", days: 30 }),
    line(3, false, 7, { kind: "quantity", min: 3, max: 10 }),
    line(6, false, 7),
    line(4, false, 10, { kind: "quantity", min: 3, max: 7 }),
    line(5, false, 1, { kind: "payment" }),
  ]);
  const select = async (id: number) => {
    await page.getByRole("searchbox").fill(`TEST-${id}`);
    await page.locator(`[data-line="${id}"]`).click();
  };
  await select(2);
  await expect(page.getByText("30 deliveries", { exact: true })).toBeVisible();
  await select(3);
  await expect(page.getByText("7 deliveries", { exact: true })).toBeVisible();
  const count = page.getByLabel("Meal day", { exact: true });
  await select(6);
  await expect(count).toHaveValue("");
  await select(4);
  await expect(count).toHaveValue("");
  await count.fill("7");
  await expect(page.locator("[data-issue]")).toContainText("Quantity outside");
  await expect(count).toHaveAttribute("max", "40");
  await page.getByRole("searchbox").fill("TEST-5");
  await expect(page.locator('[data-line="5"]')).toBeDisabled();
});
