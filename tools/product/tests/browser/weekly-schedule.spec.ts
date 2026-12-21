import { spawn } from "node:child_process";
import { once } from "node:events";
import { createInterface } from "node:readline";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "@playwright/test";

test("schedules an order by alternate name, edits one shared Monday and preserves the purchased count", async ({
  page,
}) => {
  const dir = await mkdtemp(join(tmpdir(), "lodya-week-"));
  const child = spawn(
    process.execPath,
    ["tools/product/tests/browser/intake-runtime.mjs", "week", dir],
    { env: {}, stdio: ["pipe", "pipe", "inherit"] },
  );
  const exit = once(child, "exit");
  try {
    const lines = createInterface({ input: child.stdout });
    const { value: origin } = await lines[Symbol.asyncIterator]().next();
    expect(origin).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/);
    await page.clock.setFixedTime(new Date("2026-12-16T12:00:00Z"));
    await page.goto(origin);
    const week = page.locator("#week");
    await expect(week.locator("[data-week-range]")).toHaveText("December 14 – December 21, 2026");
    await expect(page.locator("#order-fetch-progress")).toBeHidden();
    await expect(page.locator("#order-fetch-status")).toContainText("9 products");
    await week.getByRole("searchbox").fill("Indigo Moss");
    await expect(week.getByRole("button", { name: /#403.*PLAN-REVIEW/ })).toBeVisible();
    await week.getByRole("button", { name: /#403.*PLAN-DAILY/ }).click();
    await week.getByLabel("Customer name").selectOption({ label: "Nova Fern" });
    await expect(week.getByText("8 deliveries")).toBeVisible();
    const plan = week.locator("[data-plan]");
    await expect(plan).toBeDisabled();
    let release = () => {};
    const hold = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route("**/api/service-schedules", async (route) => {
      await hold;
      await route.continue();
    });
    await week.getByRole("button", { name: "Add to schedule" }).click();
    await expect(week.locator("[data-week-message]")).toHaveText("Saving schedule…");
    await expect(plan).toBeDisabled();
    release();
    const row = week.getByRole("row", { name: /Nova Fern/ });
    const cell = (date: string) => row.locator(`[data-field-key="${date}"]`);
    const value = (date: string) => cell(date).locator("[data-cell-value]");
    const edit = async (date: string, day: string) => {
      await cell(date).click();
      await cell(date).getByRole("textbox").fill(day);
      await cell(date).getByRole("textbox").press("Enter");
    };
    await expect(row.locator("td")).toHaveCount(8);
    await expect(plan).toBeEnabled();
    await expect(row.getByLabel("No Sunday service")).toBeEmpty();
    await expect(value("2026-12-21")).toHaveText("7");
    await cell("2026-12-15").click();
    await page.keyboard.press("Delete");
    await expect(plan).toBeDisabled();
    await page.keyboard.press("Tab");
    await expect(cell("2026-12-16").getByRole("textbox")).toHaveValue("2");
    await page.keyboard.press("ArrowRight");
    await expect(cell("2026-12-17").getByRole("textbox")).toBeFocused();
    await page.keyboard.press("Delete");
    await page.keyboard.press("Escape");
    await expect(cell("2026-12-17").getByRole("textbox")).toHaveValue("3");
    await expect(value("2026-12-21")).toHaveText("6");
    await edit("2026-12-21", "");
    await expect(value("2026-12-21")).toBeEmpty();
    await week.getByRole("button", { name: "Next week" }).click();
    await expect(value("2026-12-21")).toBeEmpty();
    await expect(value("2026-12-22")).toHaveText("6");
    await expect(value("2026-12-24")).toHaveText("8");
    await expect(value("2026-12-25")).toBeEmpty();
    await edit("2026-12-21", "6");
    await expect(value("2026-12-22")).toHaveText("7");
    await edit("2026-12-21", "9");
    await expect(week.getByText("Enter a meal day from 1 to 8.")).toBeVisible();
    await week.getByRole("button", { name: "Previous week" }).click();
    await expect(value("2026-12-21")).toHaveText("6");
    await page.reload();
    await expect(row).toContainText("#403 · 8 days");
    await expect(value("2026-12-15")).toBeEmpty();
    await expect(value("2026-12-21")).toHaveText("6");
    await edit("2026-12-14", "");
    await expect(value("2026-12-16")).toHaveText("1");
    await edit("2026-12-16", "3");
    await expect(value("2026-12-17")).toHaveText("4");
    await week.getByRole("button", { name: "Next week" }).dblclick();
    await expect(week.locator("[data-week-range]")).toHaveText(
      "December 28, 2026 – January 4, 2027",
    );
    await week.getByRole("button", { name: "Today" }).click();
    await expect(value("2026-12-16")).toHaveText("3");
    const second = await page.context().newPage();
    await second.clock.setFixedTime(new Date("2026-12-16T12:00:00Z"));
    await second.goto(page.url());
    const other = second.locator('#week [data-field-key="2026-12-17"] [data-cell-value]');
    await expect(other).toHaveText("4");
    await edit("2026-12-16", "");
    await expect(other).toHaveText("3");
    await second.close();

    const open = async (name: string) =>
      page.getByRole("navigation").getByRole("link", { name, exact: true }).click();
    await week.getByRole("button", { name: "Previous week" }).click();
    await expect(week.locator("[data-week-history]")).toBeVisible();
    await expect(week.locator("[data-plan]")).toBeHidden();
    await expect(row.locator("td").last()).toHaveText("1");
    await expect(week.locator("[data-edit-cell]")).toHaveCount(0);
    await expect(week.locator('input[type="search"]')).toBeHidden();
    await open("Healthy Meals");
    const planning = page.locator("#healthy-meals [data-planning-week]");
    await expect(planning).toHaveText("December 14 – December 21, 2026");
    const reports = async (weekIndex: 0 | 1) => {
      const names = { "Free Tastings": ["Tulip", "Iris"], "Healthy Meals": ["Maple", "Juniper"] };
      for (const [report, guests] of Object.entries(names)) {
        await open(report);
        for (const name of Object.values(names).flat()) {
          const row = page.getByRole("row", { name: new RegExp(name) });
          if (name === guests[weekIndex]) await expect(row).toBeVisible();
          else await expect(row).toHaveCount(0);
        }
      }
    };
    await reports(0);
    await open("Weekly schedule");
    await week.getByRole("button", { name: "Today" }).click();
    await week.getByRole("button", { name: "Next week" }).click();
    await open("Healthy Meals");
    await expect(planning).toHaveText("December 21 – December 28, 2026");
    await reports(1);
    await open("Weekly schedule");
    await week.getByRole("button", { name: "Plan", exact: true }).click();
    await expect(page).toHaveURL(/#customer-menus$/);
    await expect(page.locator("#customer-menus [data-planning-week]")).toHaveText(
      "December 21 – December 28, 2026",
    );
    await expect(page.locator("[data-plan-result]")).toContainText("not implemented");
    await open("Production List");
    await expect(page.locator("#production-list [data-planning-week]")).toHaveText(
      "December 21 – December 28, 2026",
    );
    await expect(page.getByRole("heading", { name: "No approved menu" })).toBeVisible();
    await open("Weekly schedule");
    await week.getByRole("button", { name: "Today" }).click();
    await open("Customer Menus");
    await expect(page.locator("[data-plan-result]")).toContainText("No draft for this week");
    await open("Healthy Meals");
    await page.reload();
    await expect(planning).toHaveText("December 14 – December 21, 2026");
  } finally {
    try {
      child.stdin.end();
      expect((await exit)[0]).toBe(0);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  }
});
