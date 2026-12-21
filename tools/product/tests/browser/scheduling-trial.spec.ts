import { expect, test, type Page } from "@playwright/test";
import {
  SCHEDULE_DISCOVERY_CONTRACT,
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
  await page.route(`**${SCHEDULE_DISCOVERY_CONTRACT.path}`, (route) => {
    const query = route.request().postDataJSON();
    const matches =
      query.search === "missing"
        ? []
        : query.status === "confirmed"
          ? lines.filter((line) => line.schedule !== null)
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
  await page.goto("/#service-scheduling");
}

test("retains an unsaved delivery allowance when the selected line is outside the filter", async ({
  page,
}) => {
  await showLines(page, [line(2), line(3, true)]);
  const search = page.getByRole("searchbox", { name: "Find orders" });
  const select = page.getByLabel("Order Line", { exact: true });
  const allowance = page.getByLabel("Confirmed deliveries");
  await select.selectOption("2");
  await allowance.fill("7");
  await search.fill("missing");
  await expect(page.getByText("No matching lines")).toBeVisible();
  await expect(select).toHaveValue("2");
  await expect(allowance).toHaveValue("7");
  await search.clear();
  await page.getByLabel("Schedule status").selectOption("confirmed");
  await select.selectOption("3");
  await expect(allowance).toHaveValue("3");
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
