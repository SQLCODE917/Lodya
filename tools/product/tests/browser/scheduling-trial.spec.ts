import { expect, test, type Page } from "@playwright/test";
import {
  buildRecipeSeed,
  LIST_RECIPES_CONTRACT,
  recipeWarnings,
  SAVE_SERVICE_SCHEDULE_CONTRACT,
  SERVICE_PREVIEW_CONTRACT,
  SOUP_MENU_PREVIEW_CONTRACT,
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

async function preparePair(page: Page) {
  const recipes = buildRecipeSeed([
    {
      sourceRow: 2,
      chineseDishName: null,
      rawIngredient: "Carrot",
      rawAmount: null,
      cookedIngredient: null,
      cookedAmount: null,
      chineseNote: null,
      englishDishName: "Carrot soup",
      englishRawIngredient: "Carrot",
      englishAmount: null,
      englishNote: null,
    },
  ]).seed.recipes;
  if (!recipes[0]) throw Error("Missing soup fixture.");
  const recipe = { key: recipes[0].sourceKey, name: "Carrot soup" };
  await page.route(`**${LIST_RECIPES_CONTRACT.path}`, (route) =>
    route.fulfill(
      LIST_RECIPES_CONTRACT.encodeResponse({ recipes, warnings: recipes.flatMap(recipeWarnings) }),
    ),
  );
  let delayed = false;
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(`**${SOUP_MENU_PREVIEW_CONTRACT.path}`, async (route) => {
    if (delayed) await gate;
    const base = { date, mealPlanDay: 1, issue: null, recipe };
    await route.fulfill(
      SOUP_MENU_PREVIEW_CONTRACT.encodeResponse({
        outcome: "pair",
        drafts: [
          { ...base, customerId: "2", recipient: "River", week: 1, portions: 2 },
          { ...base, customerId: "3", recipient: "Lake", week: 2, portions: 3 },
        ],
        totals: [{ recipe, portions: 5 }],
      }),
    );
  });
  const lines = [line(2, true), line(3, true)];
  await showLines(page, lines);
  const field = (name: string) => page.getByLabel(name, { exact: true });
  await page.getByText("Soup menu preview", { exact: true }).click();
  await field("Menu Service Date").fill(date);
  await field("Menu Order Line").selectOption("2");
  await field("Week 1 confirmed for this date").check();
  await field("Confirmed soup portions").fill("2");
  const pair = page.getByText("Preview two recipients", { exact: true });
  await pair.click();
  await field("Second Menu Order Line").selectOption("3");
  await field("Second Week 2 start date").fill(date);
  const portions = field("Second confirmed soup portions");
  await portions.fill("3");
  await field("Week 1 soups").selectOption(recipe.key);
  const approvals = field("Week 2 soups");
  await approvals.selectOption(recipe.key);
  const submit = page.getByRole("button", { name: "Preview soup menu" });
  const totals = page.getByRole("table", { name: "Soup portion totals" });
  const five = async () => {
    await submit.click();
    await expect(totals.getByRole("cell", { name: "5", exact: true })).toBeVisible();
  };
  async function delayPreview() {
    delayed = true;
    const sent = page.waitForRequest((r) => r.url().endsWith(SOUP_MENU_PREVIEW_CONTRACT.path));
    await submit.click();
    await sent;
  }
  async function releaseAndCheck() {
    const received = page.waitForResponse((r) => r.url().endsWith(SOUP_MENU_PREVIEW_CONTRACT.path));
    release();
    await (await received).finished();
    await page.evaluate(
      () =>
        new Promise<void>((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        ),
    );
    await expect(page.locator("[data-soup-result]")).toBeEmpty();
    await expect(page.locator("[data-soup-status]")).toBeEmpty();
    await expect(submit).toBeEnabled();
  }
  return { lines, five, approvals, recipe, totals, portions, pair, delayPreview, releaseAndCheck };
}

test("discards soup totals on edits and ignores responses for previous inputs", async ({
  page,
}) => {
  const { five, approvals, recipe, totals, portions, pair, delayPreview, releaseAndCheck } =
    await preparePair(page);
  await five();
  await approvals.selectOption([]);
  await expect(totals).toHaveCount(0);
  await expect(page.locator("[data-soup-status]")).toBeEmpty();
  await approvals.selectOption(recipe.key);
  await five();
  await portions.fill("4");
  await expect(totals).toHaveCount(0);
  await portions.fill("3");
  await five();
  await pair.click();
  await expect(totals).toHaveCount(0);
  await pair.click();
  await delayPreview();
  await portions.fill("");
  await releaseAndCheck();
});

test("a five-portion response arriving after a schedule save cannot restore the draft", async ({
  page,
}) => {
  const { lines, five, delayPreview, releaseAndCheck } = await preparePair(page);
  const nextStart = "2027-01-11";
  await page.route(`**${SAVE_SERVICE_SCHEDULE_CONTRACT.path}`, async (route) => {
    const first = lines[0];
    if (!first?.schedule) throw Error("Missing first schedule.");
    const schedule = { ...first.schedule, firstServiceDate: nextStart, revision: 2 };
    expect(route.request().postDataJSON()).toMatchObject({
      lineId: first.lineId,
      firstServiceDate: nextStart,
      expectedRevision: 1,
    });
    lines[0] = { ...first, schedule };
    await route.fulfill(
      SAVE_SERVICE_SCHEDULE_CONTRACT.encodeResponse({ outcome: "saved", schedule }),
    );
  });
  await five();
  await page.getByLabel("Order Line", { exact: true }).selectOption("2");
  await page.getByLabel("First Service Date").fill(nextStart);
  await delayPreview();
  await page.getByRole("button", { name: "Save schedule" }).click();
  await expect(page.locator("[data-schedule-status]")).toHaveText("Schedule saved.");
  await expect(page.getByLabel("First Service Date")).toHaveValue(nextStart);
  await releaseAndCheck();
});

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
