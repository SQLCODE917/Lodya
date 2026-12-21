import { execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { expect, type Page, test as base } from "@playwright/test";

async function startRuntime(databasePath: string) {
  const child = spawn(process.execPath, ["apps/backend/dist/production.js"], {
    env: {
      ...process.env,
      LODYA_DATABASE_PATH: databasePath,
      LODYA_HOST: "127.0.0.1",
      LODYA_PORT: "0",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let stderr = "";
  child.stderr.setEncoding("utf8").on("data", (chunk) => {
    stderr += chunk;
  });
  try {
    const origin = await new Promise<string>((resolve, reject) => {
      let stdout = "";
      const timeout = setTimeout(
        () => reject(new Error("Local Runtime startup timed out.")),
        10_000,
      );
      child.once("error", (error) => {
        clearTimeout(timeout);
        reject(error);
      });
      child.once("exit", (code) => {
        clearTimeout(timeout);
        reject(new Error(`Local Runtime exited with ${code}: ${stderr}`));
      });
      child.stdout.setEncoding("utf8").on("data", (chunk) => {
        stdout += chunk;
        const match = /Lodya listening at (http:\/\/127\.0\.0\.1:\d+)/.exec(stdout);
        if (match?.[1]) {
          clearTimeout(timeout);
          resolve(match[1]);
        }
      });
    });
    return {
      origin,
      async close() {
        if (child.exitCode !== null || child.signalCode !== null) return;
        const exited = once(child, "exit");
        child.kill("SIGTERM");
        const [code] = await exited;
        expect(code).toBe(0);
      },
    };
  } catch (error) {
    child.kill("SIGKILL");
    throw error;
  }
}

const test = base.extend<{
  order: { number: string; sku: string };
  runtime: { origin: string; reopen(): Promise<string> };
}>({
  order: { number: "TEST-A1-DEC21", sku: "TEST-PP-1" },
  runtime: async ({ order }, use) => {
    const directory = await mkdtemp(join(tmpdir(), "lodya-scheduling-"));
    const databasePath = join(directory, "lodya.sqlite");
    const receiptPath = join(directory, "receipt.json");
    let runtime: Awaited<ReturnType<typeof startRuntime>> | undefined;
    try {
      await writeFile(
        receiptPath,
        JSON.stringify({
          orderNumber: order.number,
          createdOn: "2026-12-21T12:00:00.000Z",
          firstName: "Synthetic",
          lastName: "Buyer",
          lines: [{ sku: order.sku, productName: "Synthetic meal package", quantity: 1 }],
        }),
      );
      const importReceipt = () =>
        JSON.parse(
          execFileSync(
            process.execPath,
            ["apps/backend/dist/import-orders.js", "manual", receiptPath],
            {
              env: { ...process.env, LODYA_DATABASE_PATH: databasePath },
              encoding: "utf8",
            },
          ),
        );
      expect(importReceipt()).toMatchObject({ outcome: "added" });
      expect(importReceipt()).toMatchObject({ outcome: "existing" });
      const database = new DatabaseSync(databasePath);
      try {
        database.exec(`
          INSERT INTO customers (customer_id, display_name, first_source_row, friday)
          VALUES ('synthetic-a', 'Synthetic Recipient', 2, 8),
                 ('synthetic-b', 'Synthetic Recipient', 3, 9);
          INSERT INTO editable_settings (id, planning_date_from, planning_date_to)
          VALUES (1, '2027-01-06', '2027-01-12');
        `);
      } finally {
        database.close();
      }
      runtime = await startRuntime(databasePath);
      await use({
        origin: runtime.origin,
        async reopen() {
          await runtime?.close();
          runtime = await startRuntime(databasePath);
          return runtime.origin;
        },
      });
    } finally {
      await runtime?.close();
      await rm(directory, { recursive: true, force: true });
    }
  },
});

const testWithErrors = test.extend<{ runtimeErrors: void }>({
  runtimeErrors: [
    async ({ page }, use) => {
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(error.message));
      page.on("console", (message) => {
        if (message.type() === "error") errors.push(message.text());
      });
      page.on("response", (response) => {
        if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`);
      });
      await use();
      expect(errors).toEqual([]);
    },
    { auto: true },
  ],
});

async function openLedger(page: Page, origin: string, orderNumber: string) {
  await page.goto(origin);
  await page.getByRole("link", { name: "Orders", exact: true }).click();
  const ledger = page.getByRole("table", { name: "Orders and Order Lines in ledger order" });
  await expect(ledger.getByRole("row").filter({ hasText: orderNumber })).toHaveCount(1);
  await expect(ledger).toContainText("Synthetic");
  await expect(ledger).toContainText("Buyer");
}

async function openScheduling(page: Page) {
  const link = page.getByRole("link", { name: "Service Scheduling" });
  await expect(link).toBeVisible();
  await link.click();
}

async function preview(page: Page, from: string, to: string) {
  await page.getByLabel("Demand from").fill(from);
  await page.getByLabel("Demand through").fill(to);
  await page.getByRole("button", { name: "Preview demand" }).click();
}

function dateRow(page: Page, date: string) {
  return page
    .getByRole("table", { name: "Dated meal demand" })
    .getByRole("row")
    .filter({ has: page.getByRole("cell", { name: date, exact: true }) });
}

async function schedule(
  page: Page,
  orderNumber: string,
  recipient: string,
  start: string,
  deliveries: string,
  skips = "",
) {
  const line = page.getByLabel("Order Line", { exact: true });
  const option = line.getByRole("option", { name: new RegExp(orderNumber) });
  await expect(option).toHaveCount(1);
  await line.selectOption((await option.getAttribute("value")) ?? "");
  await page.getByLabel("Recipient", { exact: true }).selectOption({ label: recipient });
  await page.getByLabel("First Service Date").fill(start);
  await page.getByLabel("Confirmed deliveries").fill(deliveries);
  await page.getByLabel("Skipped dates").fill(skips);
  await page.getByRole("button", { name: "Save schedule" }).click();
  await expect(page.getByText("Schedule saved.", { exact: true })).toBeVisible();
}

testWithErrors(
  "baseline shows one real manual receipt after two imports",
  async ({ page, runtime, order }) => {
    await openLedger(page, runtime.origin, order.number);
  },
);

testWithErrors(
  "A1 links a delayed delivery to the selected local recipient and survives reopening",
  async ({ page, runtime, order }) => {
    await openLedger(page, runtime.origin, order.number);
    await openScheduling(page);
    await preview(page, "2027-01-08", "2027-01-08");
    const unresolved = page.getByRole("table", { name: "Unresolved Order Lines" });
    await expect(unresolved).toContainText(order.number);
    await expect(unresolved).toContainText("Recipient and entitlement unconfirmed");
    await expect(dateRow(page, "2027-01-08")).toHaveText(/No demand/);

    await schedule(page, order.number, "Synthetic Recipient (synthetic-b)", "2027-01-08", "1");
    await preview(page, "2026-12-21", "2026-12-21");
    await expect(dateRow(page, "2026-12-21")).toHaveText(/No demand/);

    await preview(page, "2027-01-08", "2027-01-08");
    const delivery = dateRow(page, "2027-01-08");
    await expect(delivery).toHaveCount(1);
    await expect(delivery).toContainText("Synthetic Recipient (synthetic-b)");
    await expect(delivery).toContainText("Day 1");
    await expect(delivery).not.toContainText("synthetic-a");
    await expect(delivery).not.toContainText("Buyer");

    await page.goto(await runtime.reopen());
    await openScheduling(page);
    await preview(page, "2027-01-08", "2027-01-08");
    await expect(delivery).toHaveCount(1);
    await expect(delivery).toContainText("Synthetic Recipient (synthetic-b)");
    await expect(delivery).toContainText("Day 1");

    await page.getByRole("link", { name: "Customer Menus", exact: true }).click();
    await page.locator("#customer-menu-day").selectOption("friday");
    const imported = page
      .locator("#customer-menus-view tbody tr")
      .filter({ hasText: "Synthetic Recipient" });
    await expect(imported.locator("td:first-of-type")).toHaveText(["Day 8", "Day 9"]);
  },
);

testWithErrors.describe("A2", () => {
  testWithErrors.use({ order: { number: "TEST-A2-DEC21", sku: "TEST-PP-4" } });

  testWithErrors(
    "counts four deliveries across a skipped Saturday and expires on Monday",
    async ({ page, runtime, order }) => {
      await openLedger(page, runtime.origin, order.number);
      await openScheduling(page);
      // Explicit synthetic entitlement of four deliveries for the single unit of TEST-PP-4.
      await schedule(
        page,
        order.number,
        "Synthetic Recipient (synthetic-a)",
        "2027-01-06",
        "4",
        "2027-01-09",
      );
      await preview(page, "2027-01-06", "2027-01-10");
      await expect(dateRow(page, "2027-01-06")).toContainText("Day 1");
      await expect(dateRow(page, "2027-01-07")).toContainText("Day 2");
      await expect(dateRow(page, "2027-01-08")).toContainText("Day 3");
      await expect(dateRow(page, "2027-01-09")).toContainText("Skipped delivery");
      await expect(dateRow(page, "2027-01-09")).not.toContainText("Day 4");
      await expect(dateRow(page, "2027-01-10")).toContainText("No Sunday service");

      await preview(page, "2027-01-11", "2027-01-12");
      await expect(dateRow(page, "2027-01-11")).toContainText("Day 4");
      await expect(dateRow(page, "2027-01-12")).toContainText("No demand");
    },
  );
});
