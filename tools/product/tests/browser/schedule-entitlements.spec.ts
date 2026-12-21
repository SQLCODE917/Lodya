import { execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { DatabaseSync } from "node:sqlite";
import { expect, test, type Page } from "@playwright/test";

const date = "2027-01-08";
const sku = "SYNTHETIC-ENTITLEMENT";

async function prepare(directory: string) {
  const databasePath = join(directory, "entitlement.sqlite");
  const receipt = join(directory, "receipt.json");
  const rulesPath = join(directory, "rules.json");
  await writeFile(
    receipt,
    JSON.stringify({
      orderNumber: "ENTITLEMENT-RESTART",
      firstName: "Synthetic Buyer",
      createdOn: "2026-12-21T12:00:00.000Z",
      lines: [{ sku, productName: "Synthetic package", quantity: 1 }],
    }),
  );
  const env = {
    ...process.env,
    LODYA_DATABASE_PATH: databasePath,
    LODYA_PACKAGE_RULES_FILE: rulesPath,
    LODYA_HOST: "127.0.0.1",
    LODYA_PORT: "0",
  };
  delete env.SQUARESPACE_API_KEY;
  execFileSync(process.execPath, ["apps/backend/dist/import-orders.js", "manual", receipt], {
    env,
    stdio: "pipe",
  });
  using database = new DatabaseSync(databasePath);
  database.exec(`
    INSERT INTO squarespace_responses (id, body) VALUES (1, '{"result":[]}');
    UPDATE orders SET origin = 'squarespace', squarespace_id = 'synthetic-restart', response_id = 1
    WHERE order_number = 'manual:ENTITLEMENT-RESTART';
    INSERT INTO customers (customer_id,display_name,first_source_row)
    VALUES ('recipient','Synthetic Recipient',2);
    INSERT INTO recipes (id,source_key,chinese_name,english_name,first_source_row)
    VALUES (1,'fixture-soup','湯','Fixture Soup',2);
    INSERT INTO recipe_components (recipe_id,source_row,chinese_dish_name,english_dish_name,english_raw_ingredient)
    VALUES (1,2,'湯','Fixture Soup','Synthetic ingredient');
  `);
  expect(database.prepare("SELECT origin FROM orders").get()).toEqual({ origin: "squarespace" });
  return { databasePath, rulesPath, env };
}

type Run = Awaited<ReturnType<typeof prepare>>;
async function withRuntime(
  page: Page,
  run: Run,
  days: number,
  act: (origin: string) => Promise<void>,
) {
  await writeFile(run.rulesPath, JSON.stringify([{ sku, rule: { kind: "fixed", days } }]));
  const child = spawn(process.execPath, ["apps/backend/dist/production.js"], {
    env: run.env,
    stdio: ["ignore", "pipe", "pipe"],
  });
  const exited = once(child, "exit");
  let stderr = "";
  child.stderr.setEncoding("utf8").on("data", (chunk) => {
    stderr += chunk;
  });
  const lines = createInterface({ input: child.stdout });
  try {
    let origin = "";
    for await (const line of lines) {
      const found = /Lodya listening at (http:\/\/127\.0\.0\.1:\d+)/.exec(line)?.[1];
      if (found) {
        origin = found;
        break;
      }
    }
    expect(origin, stderr).not.toBe("");
    await page.goto(`${origin}/#service-scheduling`);
    await act(origin);
  } finally {
    try {
      await page.goto("about:blank");
    } finally {
      lines.close();
      child.kill("SIGTERM");
      expect((await exited)[0], stderr).toBe(0);
    }
  }
}

async function previewDemand(page: Page) {
  await page.getByLabel("Demand from").fill(date);
  await page.getByLabel("Demand through").fill(date);
  const response = page.waitForResponse(
    (res) => new URL(res.url()).pathname === "/api/dated-demand",
  );
  await page.getByRole("button", { name: "Preview demand" }).click();
  const result = await (await response).json();
  await expect(page.getByText("Preview updated.", { exact: true })).toBeVisible();
  return result.preview.demand;
}

test("a changed verified rule requires review throughout the runtime before repair", async ({
  page,
}) => {
  const directory = await mkdtemp(join(tmpdir(), "lodya-entitlement-restart-"));
  try {
    const run = await prepare(directory);
    const line = page.getByLabel("Order Line", { exact: true });
    const count = page.getByLabel("Confirmed deliveries");
    const status = page.getByLabel("Schedule status");
    const unresolved = page.getByRole("table", { name: "Unresolved Order Lines" });
    const save = page.getByRole("button", { name: "Save schedule" });

    await withRuntime(page, run, 7, async () => {
      await line.selectOption("2");
      await expect(count).toHaveValue("7");
      await expect(count).not.toBeEditable();
      await page.getByLabel("Recipient", { exact: true }).selectOption("recipient");
      await page.getByLabel("First Service Date").fill(date);
      await save.click();
      await expect(page.getByText("Schedule saved.", { exact: true })).toBeVisible();
      expect(await previewDemand(page)).toMatchObject([
        { status: "delivery", mealPlanDay: 1, lineIds: [2] },
      ]);
    });

    await withRuntime(page, run, 30, async (origin) => {
      await status.selectOption("confirmed");
      await expect(page.getByText("No matching lines")).toBeVisible();
      await status.selectOption("review");
      await expect(unresolved).toContainText("Saved days conflict with the purchase.");
      await line.selectOption("2");
      await expect(page.getByLabel("First Service Date")).toHaveValue(date);
      await expect(count).toHaveValue("30");

      expect(await previewDemand(page)).toMatchObject([{ status: "empty", lineIds: [] }]);
      await page.getByText("Soup menu preview", { exact: true }).click();
      await expect(
        page.getByLabel("Menu Order Line", { exact: true }).locator("option"),
      ).toHaveCount(1);
      const soup = await page.request.post(`${origin}/api/soup-menu-preview`, {
        data: {
          lineId: 2,
          date,
          weekTwoStart: null,
          weekOneConfirmed: true,
          portions: 2,
          weekOneRecipeKeys: ["fixture-soup"],
          weekTwoRecipeKeys: [],
        },
      });
      expect(await soup.json()).toEqual({
        outcome: "rejected",
        reason: "Saved days conflict with the purchase. Review and save the schedule again.",
      });

      const submit = (deliveryAllowance: number) =>
        page.request.put(`${origin}/api/service-schedules`, {
          data: {
            lineId: 2,
            customerId: "recipient",
            firstServiceDate: date,
            deliveryAllowance,
            skippedDates: [],
            expectedRevision: 1,
          },
        });
      expect(await (await submit(7)).json()).toEqual({
        outcome: "rejected",
        reason: "This purchase grants 30 deliveries.",
      });
      const acknowledgment = page.getByRole("checkbox", {
        name: "I reviewed the change from 7 to 30 deliveries",
      });
      await expect(acknowledgment).toBeVisible();
      await expect(acknowledgment).toHaveJSProperty("required", true);
      expect(await (await submit(30)).json()).toEqual({
        outcome: "rejected",
        reason: "Review the change to the verified delivery allowance before saving.",
      });
      {
        using database = new DatabaseSync(run.databasePath, { readOnly: true });
        expect(
          database.prepare("SELECT delivery_allowance, revision FROM service_schedules").get(),
        ).toEqual({
          delivery_allowance: 7,
          revision: 1,
        });
      }
      await acknowledgment.check();
      await save.click();
      await expect(page.getByText("Schedule saved.", { exact: true })).toBeVisible();
      await expect(unresolved).not.toContainText(sku);
      expect(await previewDemand(page)).toMatchObject([
        { status: "delivery", mealPlanDay: 1, lineIds: [2] },
      ]);
      await status.selectOption("confirmed");
      await expect(line.locator("option").nth(1)).toHaveValue("2");
    });

    using database = new DatabaseSync(run.databasePath, { readOnly: true });
    expect(
      database
        .prepare("SELECT first_service_date, delivery_allowance, revision FROM service_schedules")
        .get(),
    ).toEqual({
      first_service_date: date,
      delivery_allowance: 30,
      revision: 2,
    });
    expect(database.prepare("SELECT COUNT(*) AS count FROM menu_assignments").get()).toEqual({
      count: 0,
    });
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
