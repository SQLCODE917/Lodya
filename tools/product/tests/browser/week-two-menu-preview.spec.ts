import { execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { DatabaseSync } from "node:sqlite";
import { expect, type Page, test } from "@playwright/test";

const receipt = "TEST-MENU-WEEK";
const serviceDate = "2027-01-08";
const syntheticBirthDate = "2026-12-31";

async function withRuntime(run: (origin: string) => Promise<void>) {
  const directory = await mkdtemp(join(tmpdir(), "lodya-menu-week-"));
  const databasePath = join(directory, "lodya.sqlite");
  const path = join(directory, "receipt.json");
  try {
    await writeFile(
      path,
      JSON.stringify({
        orderNumber: receipt,
        createdOn: "2026-12-21T12:00:00.000Z",
        firstName: "Synthetic Buyer",
        lines: [{ sku: "TEST-MENU-SOUP", productName: "Synthetic soup package", quantity: 1 }],
      }),
    );
    const env = {
      ...process.env,
      LODYA_DATABASE_PATH: databasePath,
      LODYA_HOST: "127.0.0.1",
      LODYA_PORT: "0",
    };
    const imported = execFileSync(
      process.execPath,
      ["apps/backend/dist/import-orders.js", "manual", path],
      { env, encoding: "utf8" },
    );
    expect(JSON.parse(imported)).toEqual({ outcome: "added" });
    {
      using database = new DatabaseSync(databasePath);
      database.exec(`
        INSERT INTO customers (customer_id, display_name, first_source_row, friday)
        VALUES ('synthetic-week-customer', 'Synthetic Menu Recipient', 2, 7);
        INSERT INTO editable_settings (id, planning_date_from, planning_date_to)
        VALUES (1, '2027-01-08', '2027-01-08');
        INSERT INTO recipes (id, source_key, english_name, first_source_row)
        VALUES (1, 'test-week-one', 'Week One Only Soup', 2),
               (2, 'test-week-two', 'Week Two Only Soup', 3),
               (3, 'test-shared', 'Shared Week Soup', 4);
        INSERT INTO recipe_components (recipe_id, source_row, english_dish_name, english_raw_ingredient)
        VALUES (1, 2, 'Week One Only Soup', 'Synthetic ingredient'),
               (2, 3, 'Week Two Only Soup', 'Synthetic ingredient'),
               (3, 4, 'Shared Week Soup', 'Synthetic ingredient');
      `);
    }
    const child = spawn(process.execPath, ["apps/backend/dist/production.js"], {
      env,
      stdio: ["ignore", "pipe", "pipe"],
    });
    const exited = once(child, "exit");
    const lines = createInterface({ input: child.stdout });
    let stderr = "";
    child.stderr.setEncoding("utf8").on("data", (chunk) => {
      stderr += chunk;
    });
    try {
      let origin = "";
      for await (const line of lines) {
        const match = /Lodya listening at (http:\/\/127\.0\.0\.1:\d+)/.exec(line);
        if (match?.[1]) {
          origin = match[1];
          break;
        }
      }
      expect(origin, stderr).not.toBe("");
      await run(origin);
    } finally {
      lines.close();
      child.kill("SIGTERM");
      const [code] = await exited;
      expect(code, stderr).toBe(0);
    }
    using database = new DatabaseSync(databasePath, { readOnly: true });
    expect(database.prepare("SELECT count(*) AS count FROM menu_assignments").get()).toEqual({
      count: 0,
    });
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

async function openVerifiedDemand(page: Page, origin: string) {
  await page.goto(origin);
  await page.getByRole("link", { name: "Orders", exact: true }).click();
  const ledger = page.getByRole("table", { name: "Orders and Order Lines in ledger order" });
  await expect(ledger.getByRole("row").filter({ hasText: receipt })).toHaveCount(1);
  await page.getByRole("link", { name: "Recipes", exact: true }).click();
  for (const recipe of ["Week One Only Soup", "Week Two Only Soup", "Shared Week Soup"])
    await expect(
      page.getByRole("cell", { name: `English name ingredient 1 of ${recipe}`, exact: true }),
    ).toBeVisible();

  await page.getByRole("link", { name: "Service Scheduling" }).click();
  const line = page.getByLabel("Order Line", { exact: true });
  const option = line.getByRole("option", { name: new RegExp(receipt) });
  await expect(option).toHaveCount(1);
  await line.selectOption((await option.getAttribute("value")) ?? "");
  await page.getByLabel("Recipient", { exact: true }).selectOption("synthetic-week-customer");
  await page.getByLabel("First Service Date").fill(serviceDate);
  await page.getByLabel("Confirmed deliveries").fill("1");
  await page.getByRole("button", { name: "Save schedule" }).click();
  await expect(page.getByText("Schedule saved.", { exact: true })).toBeVisible();
  await page.getByLabel("Demand from").fill(serviceDate);
  await page.getByLabel("Demand through").fill(serviceDate);
  await page.getByRole("button", { name: "Preview demand" }).click();
  const demand = page.getByRole("table", { name: "Dated meal demand" });
  await expect(demand.getByRole("row").filter({ hasText: serviceDate })).toContainText("Day 1");
  await expect(demand).toContainText("Synthetic Menu Recipient");
}

test("baseline shows the imported receipt, Recipe Catalog, and genuine Day 1 demand", async ({
  page,
}) => {
  await withRuntime((origin) => openVerifiedDemand(page, origin));
});

test("W2 uses an explicit Week 2 start for Day 1 and reports an empty slot", async ({ page }) => {
  await withRuntime(async (origin) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => {
      if (message.type() === "error") errors.push(message.text());
    });
    page.on("response", (response) => {
      if (response.status() >= 400) errors.push(String(response.status()));
    });
    await openVerifiedDemand(page, origin);
    expect(errors).toEqual([]);

    const previewControl = page.getByText("Soup menu preview", { exact: true });
    await expect(previewControl).toBeVisible();
    await previewControl.click();
    const orderLine = page.getByLabel("Menu Order Line", { exact: true });
    const option = orderLine.getByRole("option", { name: new RegExp(receipt) });
    await expect(option).toHaveCount(1);
    await orderLine.selectOption((await option.getAttribute("value")) ?? "");
    await page.getByLabel("Menu Service Date").fill(serviceDate);
    // Synthetic birth fact stays in the test. The product receives only the effective date.
    const dayEight = new Date(Date.parse(syntheticBirthDate) + 8 * 86_400_000)
      .toISOString()
      .slice(0, 10);
    expect(dayEight).toBe(serviceDate);
    await page.getByLabel("Week 2 start date").fill(dayEight);
    await page.getByLabel("Confirmed soup portions").fill("2");
    const weekOne = page.getByLabel("Week 1 soups", { exact: true });
    const weekTwo = page.getByLabel("Week 2 soups", { exact: true });
    await weekOne.selectOption(["test-week-one", "test-shared"]);
    await weekTwo.selectOption(["test-week-two", "test-shared"]);

    const submit = page.getByRole("button", { name: "Preview soup menu" });
    const draft = page.getByRole("table", { name: "Soup menu draft" });
    await submit.click();
    await expect(draft).toContainText("Day 1");
    await expect(draft).toContainText("Week 2");
    await expect(draft).toContainText("Week Two Only Soup");
    await expect(draft).not.toContainText("Week One Only Soup");
    await expect(draft.getByRole("cell", { name: "2", exact: true })).toBeVisible();

    await weekTwo.selectOption("test-shared");
    await submit.click();
    await expect(draft).toContainText("Shared Week Soup");
    await weekTwo.selectOption([]);
    await submit.click();
    await expect(draft).toContainText("No approved soup Recipe for Week 2");
    await expect(draft).not.toContainText("Week One Only Soup");

    await page.getByLabel("Week 2 start date").fill("");
    await page.getByLabel("Week 1 confirmed for this date").check();
    await weekOne.selectOption("test-shared");
    await submit.click();
    await expect(draft.getByRole("cell", { name: "Week 1", exact: true })).toBeVisible();
    await expect(draft).toContainText("Shared Week Soup");

    await page.getByLabel("Week 1 confirmed for this date").uncheck();
    await submit.click();
    await expect(draft).toContainText("Menu week is unclassified for this date");

    await page.getByLabel("Week 2 start date").fill(dayEight);
    await page.getByLabel("Confirmed soup portions").fill("");
    await submit.click();
    await expect(draft).toContainText("Soup portions are unconfirmed");
    await expect(draft).not.toContainText("Shared Week Soup");

    await page.getByRole("link", { name: "Production List", exact: true }).click();
    await expect(page.locator("#production-list-view")).not.toContainText("Shared Week Soup");
    expect(errors).toEqual([]);
  });
});
