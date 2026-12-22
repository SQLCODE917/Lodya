import { execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { expect, type Page, test as base } from "@playwright/test";

async function startRuntime(databasePath: string) {
  const child = spawn(
    process.execPath,
    [
      "--import",
      "./tools/product/tests/browser/entitlement-clock.mjs",
      "apps/backend/dist/production.js",
    ],
    {
      env: {
        ...process.env,
        LODYA_DATABASE_PATH: databasePath,
        LODYA_HOST: "127.0.0.1",
        LODYA_PORT: "0",
      },
      stdio: ["ignore", "pipe", "pipe"],
    },
  );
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
          lines: [
            {
              recurringCustomerName: "Synthetic Recipient",
              sku: order.sku,
              productName: "Synthetic meal package",
              quantity: 1,
            },
          ],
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

const testWithErrors = test.extend<{ runtimeErrors: undefined }>({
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
      await use(undefined);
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
  await expect(ledger).toContainText("Synthetic Recipient");
  await ledger.getByRole("button", { name: /Details for order/ }).click();
  await expect(page.getByRole("dialog")).toContainText("Synthetic Buyer");
  await page.keyboard.press("Escape");
}

async function schedule(
  page: Page,
  orderNumber: string,
  recipient: string,
  start: string,
  mealDay: string,
) {
  await page.getByRole("link", { name: "Weekly schedule", exact: true }).click();
  await page.locator("#week").getByRole("searchbox").fill(orderNumber);
  await page.locator("[data-line]").click();
  await page.getByLabel("Customer name").selectOption({ label: recipient });
  await page.getByLabel("Delivery date").fill(start);
  await page.getByLabel("Meal day", { exact: true }).fill(mealDay);
  await page.getByRole("button", { name: "Add to schedule" }).click();
  await expect(page.getByText("Schedule saved.", { exact: true })).toBeVisible();
}
function day(page: Page, date: string) {
  return page.locator(`#week [data-field-key="${date}"] [data-cell-value]`);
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
    await schedule(page, order.number, "Synthetic Recipient (synthetic-b)", "2027-01-08", "23");
    await expect(day(page, "2027-01-08")).toHaveText("23");
    await expect(page.locator("#week tbody")).toContainText("Synthetic Recipient");
    await expect(page.locator("#week tbody")).toContainText("Needs review");
    await expect(day(page, "2027-01-07")).toBeEmpty();
    await expect(page.locator("#week td[data-history]")).toHaveCount(2);
    await expect(page.locator("#week [data-field-key='2027-01-05']")).toHaveCount(0);
    await page.goto(await runtime.reopen());
    await page.getByRole("searchbox").fill(order.number);
    await page.locator("[data-line]").click();
    await expect(page.getByLabel("Customer name")).toHaveValue("synthetic-b");
    await page.getByRole("button", { name: "Show first week" }).click();
    await expect(day(page, "2027-01-08")).toHaveText("23");
    await expect(day(page, "2027-01-09")).toBeEmpty();
  },
);

testWithErrors.describe("A2", () => {
  testWithErrors.use({ order: { number: "TEST-A2-DEC21", sku: "TEST-PP-4" } });

  testWithErrors(
    "moves an explicitly entered Saturday delivery to Monday",
    async ({ page, runtime, order }) => {
      await openLedger(page, runtime.origin, order.number);
      await schedule(page, order.number, "Synthetic Recipient (synthetic-a)", "2027-01-06", "1");
      for (const [date, value] of [
        ["07", "2"],
        ["08", "3"],
        ["09", "4"],
        ["09", ""],
      ] as const) {
        const cell = page.locator(`#week [data-field-key="2027-01-${date}"]`);
        await cell.click();
        await cell.getByRole("textbox").fill(value);
        await cell.getByRole("textbox").press("Enter");
        await expect(day(page, `2027-01-${date}`)).toHaveText(value);
      }
      for (const [date, value] of [
        ["06", "1"],
        ["07", "2"],
        ["08", "3"],
        ["09", ""],
        ["11", "4"],
      ] as const) {
        await expect(day(page, `2027-01-${date}`)).toHaveText(value);
      }
      await expect(page.getByLabel("No Sunday service")).toBeEmpty();
      await page.getByRole("button", { name: "Next week" }).click();
      await expect(day(page, "2027-01-11")).toHaveText("4");
      await expect(day(page, "2027-01-12")).toBeEmpty();
    },
  );
});
