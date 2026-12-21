import { execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import { access, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { DatabaseSync } from "node:sqlite";
import { expect, type Locator, type Page, test } from "@playwright/test";

const serviceDate = "2027-01-08";
const firstSku = "TEST-PAIR-FIRST";
const secondSku = "TEST-PAIR-SECOND";

async function selectSku(select: Locator, sku: string) {
  const option = select.getByRole("option", { name: new RegExp(sku) });
  await expect(option).toHaveCount(1);
  await select.selectOption((await option.getAttribute("value")) ?? "");
}

async function prepareDemand(page: Page, origin: string) {
  await page.goto(origin);
  await page.getByRole("link", { name: "Orders", exact: true }).click();
  const ledger = page.getByRole("table", { name: "Orders and Order Lines in ledger order" });
  await expect(ledger.getByRole("row").filter({ hasText: firstSku })).toHaveCount(1);
  await expect(ledger.getByRole("row").filter({ hasText: secondSku })).toHaveCount(1);
  await page.getByRole("link", { name: "Service Scheduling" }).click();
  for (const [sku, recipient] of [
    [firstSku, "pair-a"],
    [secondSku, "pair-b"],
  ] as const) {
    await selectSku(page.getByLabel("Order Line", { exact: true }), sku);
    await page.getByLabel("Recipient", { exact: true }).selectOption(recipient);
    await page.getByLabel("First Service Date").fill(serviceDate);
    await page.getByLabel("Confirmed deliveries").fill("1");
    await page.getByRole("button", { name: "Save schedule" }).click();
    await expect(page.getByText("Schedule saved.", { exact: true })).toBeVisible();
  }
  await page.getByLabel("Demand from").fill(serviceDate);
  await page.getByLabel("Demand through").fill(serviceDate);
  await page.getByRole("button", { name: "Preview demand" }).click();
  const demand = page.getByRole("table", { name: "Dated meal demand" });
  const deliveries = demand.getByRole("row").filter({ hasText: serviceDate });
  await expect(deliveries).toHaveCount(2);
  for (const recipient of ["Synthetic First Recipient", "Synthetic Second Recipient"])
    await expect(deliveries.filter({ hasText: recipient })).toContainText("Day 1");
}

async function withPairRuntime(run: (origin: string) => Promise<void>) {
  const directory = await mkdtemp(join(tmpdir(), "lodya-soup-pair-"));
  const databasePath = join(directory, "lodya.sqlite");
  const receiptPath = join(directory, "receipt.json");
  try {
    await writeFile(
      receiptPath,
      JSON.stringify({
        orderNumber: "TEST-PAIR-RECEIPT",
        firstName: "Synthetic Buyer",
        createdOn: "2026-12-21T12:00:00.000Z",
        lines: [firstSku, secondSku].map((sku) => ({
          sku,
          quantity: 1,
          productName: "Synthetic soup package",
        })),
      }),
    );
    const env = {
      ...process.env,
      LODYA_DATABASE_PATH: databasePath,
      LODYA_HOST: "127.0.0.1",
      LODYA_PORT: "0",
    };
    expect(
      JSON.parse(
        execFileSync(
          process.execPath,
          ["apps/backend/dist/import-orders.js", "manual", receiptPath],
          { env, encoding: "utf8" },
        ),
      ),
    ).toEqual({ outcome: "added" });
    {
      using database = new DatabaseSync(databasePath);
      database.exec(`
        INSERT INTO customers (customer_id, display_name, first_source_row)
        VALUES ('pair-a','Synthetic First Recipient',2), ('pair-b','Synthetic Second Recipient',3);
        INSERT INTO editable_settings (id, planning_date_from, planning_date_to)
        VALUES (1,'2027-01-08','2027-01-08');
        INSERT INTO recipes (id, source_key, english_name, first_source_row)
        VALUES (1,'pair-week-one','Week One Only Soup',2), (2,'pair-week-two','Week Two Only Soup',3),
               (3,'pair-shared','Shared Soup',4);
        INSERT INTO recipe_components (recipe_id, source_row, english_dish_name, english_raw_ingredient)
        VALUES (1,2,'Week One Only Soup','Synthetic ingredient'), (2,3,'Week Two Only Soup','Synthetic ingredient'),
               (3,4,'Shared Soup','Synthetic ingredient');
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
  } finally {
    try {
      if (
        await access(databasePath).then(
          () => true,
          () => false,
        )
      ) {
        using database = new DatabaseSync(databasePath, { readOnly: true });
        expect(database.prepare("SELECT count(*) AS count FROM menu_assignments").get()).toEqual({
          count: 0,
        });
      }
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  }
}

test("S2 shares only a jointly approved soup, or explains separate and incomplete placements", async ({
  page,
}) => {
  await withPairRuntime(async (origin) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => {
      if (message.type() === "error") errors.push(message.text());
    });
    page.on("response", (response) => {
      if (response.status() >= 400) errors.push(String(response.status()));
    });

    await test.step("prove two real deliveries and a working single-recipient soup draft", async () => {
      await prepareDemand(page, origin);
      await page.getByText("Soup menu preview", { exact: true }).click();
      await selectSku(page.getByLabel("Menu Order Line", { exact: true }), firstSku);
      await page.getByLabel("Menu Service Date").fill(serviceDate);
      await page.getByLabel("Week 1 confirmed for this date", { exact: true }).check();
      await page.getByLabel("Confirmed soup portions", { exact: true }).fill("2");
      await page
        .getByLabel("Week 1 soups", { exact: true })
        .selectOption(["pair-week-one", "pair-shared"]);
      await page
        .getByLabel("Week 2 soups", { exact: true })
        .selectOption(["pair-week-two", "pair-shared"]);
      await page.getByRole("button", { name: "Preview soup menu" }).click();
      await expect(page.getByRole("table", { name: "Soup menu draft" })).toContainText(
        "Week One Only Soup",
      );
      expect(errors).toEqual([]);
    });

    const pair = page.getByText("Preview two recipients", { exact: true });
    await expect(pair).toBeVisible();
    await pair.click();
    await selectSku(page.getByLabel("Second Menu Order Line", { exact: true }), secondSku);
    await page.getByLabel("Second Week 2 start date", { exact: true }).fill(serviceDate);
    const secondPortions = page.getByLabel("Second confirmed soup portions", { exact: true });
    await secondPortions.fill("3");
    const preview = page.getByRole("button", { name: "Preview soup menu" });
    const draft = page.getByRole("table", { name: "Soup menu draft" });
    const first = draft.getByRole("row").filter({ hasText: "Synthetic First Recipient" });
    const second = draft.getByRole("row").filter({ hasText: "Synthetic Second Recipient" });
    const totals = page.getByRole("table", { name: "Soup portion totals" });

    await preview.click();
    await expect(first).toContainText("Shared Soup");
    await expect(first).toContainText("Week 1");
    await expect(second).toContainText("Shared Soup");
    await expect(second).toContainText("Week 2");
    await expect(second).toContainText("Day 1");
    await expect(second).not.toContainText("Week One Only Soup");
    await expect(
      totals
        .getByRole("row")
        .filter({ hasText: "Shared Soup" })
        .getByRole("cell", { name: "5", exact: true }),
    ).toBeVisible();

    const weekTwo = page.getByLabel("Week 2 soups", { exact: true });
    await weekTwo.selectOption("pair-week-two");
    await preview.click();
    await expect(first).toContainText("Week One Only Soup");
    await expect(second).toContainText("Week Two Only Soup");
    await expect(second).not.toContainText("Week One Only Soup");
    await expect(draft).not.toContainText("Shared Soup");
    await expect(
      totals
        .getByRole("row")
        .filter({ hasText: "Week One Only Soup" })
        .getByRole("cell", { name: "2", exact: true }),
    ).toBeVisible();
    await expect(
      totals
        .getByRole("row")
        .filter({ hasText: "Week Two Only Soup" })
        .getByRole("cell", { name: "3", exact: true }),
    ).toBeVisible();

    await weekTwo.selectOption([]);
    await preview.click();
    await expect(second).toContainText("No approved soup Recipe for Week 2");
    await expect(second).not.toContainText("Week One Only Soup");
    await expect(totals).toHaveCount(0);

    await weekTwo.selectOption(["pair-week-two", "pair-shared"]);
    await secondPortions.fill("");
    await preview.click();
    await expect(second).toContainText("Soup portions are unconfirmed.");
    await expect(totals).toHaveCount(0);
    expect(errors).toEqual([]);
  });
});
