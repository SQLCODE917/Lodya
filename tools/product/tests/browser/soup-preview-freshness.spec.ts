import { execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { DatabaseSync } from "node:sqlite";
import { expect, type Page, test as base } from "@playwright/test";
import { SOUP_MENU_PREVIEW_CONTRACT } from "../../../../packages/core/dist/index.js";

const date = "2027-01-08";
const moved = "2027-01-11";
const recipe = "synthetic-soup";
const remoteNotice = "A schedule changed in another tab. Preview again.";

const test = base.extend<{ origin: string }>({
  origin: async ({ context }, use) => {
    const directory = await mkdtemp(join(tmpdir(), "lodya-soup-freshness-"));
    const databasePath = join(directory, "lodya.sqlite");
    const receipt = join(directory, "receipt.json");
    try {
      await writeFile(
        receipt,
        JSON.stringify({
          orderNumber: "TEST-SOUP-FRESHNESS",
          firstName: "Synthetic Buyer",
          createdOn: "2026-12-21T12:00:00.000Z",
          lines: ["FIRST-SOUP", "SECOND-SOUP"].map((sku) => ({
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
      delete env.SQUARESPACE_API_KEY;
      expect(
        JSON.parse(
          execFileSync(
            process.execPath,
            ["apps/backend/dist/import-orders.js", "manual", receipt],
            { env, encoding: "utf8" },
          ),
        ),
      ).toEqual({ outcome: "added" });
      {
        using database = new DatabaseSync(databasePath);
        database.exec(`
          INSERT INTO customers (customer_id, display_name, first_source_row)
          VALUES ('first','Synthetic River',2), ('second','Synthetic Lake',3);
          INSERT INTO editable_settings (id, planning_date_from, planning_date_to) VALUES (1,'2027-01-08','2027-01-11');
          INSERT INTO recipes (id, source_key, english_name, first_source_row) VALUES (1,'synthetic-soup','Synthetic Soup',2);
          INSERT INTO recipe_components (recipe_id, source_row, english_dish_name, english_raw_ingredient)
          VALUES (1,2,'Synthetic Soup','Synthetic ingredient');
          INSERT INTO service_schedules (line_id, customer_id, first_service_date, delivery_allowance, skipped_dates, revision)
          SELECT source_row, CASE sku WHEN 'FIRST-SOUP' THEN 'first' ELSE 'second' END, '2027-01-08', 3, '[]', 1
          FROM order_lines WHERE sku IN ('FIRST-SOUP', 'SECOND-SOUP');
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
        await use(origin);
      } finally {
        await context.close();
        lines.close();
        child.kill("SIGTERM");
        const [code] = await exited;
        expect(code, stderr).toBe(0);
        using database = new DatabaseSync(databasePath, { readOnly: true });
        expect(database.prepare("SELECT count(*) AS count FROM menu_assignments").get()).toEqual({
          count: 0,
        });
      }
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  },
});

function observeErrors(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  page.on("response", (response) => {
    if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`);
  });
  return errors;
}

function fields(page: Page) {
  return (name: string) => page.getByLabel(name, { exact: true });
}

async function preparePair(page: Page, origin: string) {
  await page.goto(`${origin}/#service-scheduling`);
  await page.getByText("Soup menu preview", { exact: true }).click();
  const field = fields(page);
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
  await field("Week 1 soups").selectOption(recipe);
  const approvals = field("Week 2 soups");
  await approvals.selectOption(recipe);
  const submit = page.getByRole("button", { name: "Preview soup menu" });
  const totals = page.getByRole("table", { name: "Soup portion totals" });
  const status = page.locator("[data-soup-status]");
  const draft = page.getByRole("table", { name: "Soup menu draft" });
  const expectFive = async () => {
    await submit.click();
    await expect(totals.getByRole("cell", { name: "5", exact: true })).toBeVisible();
  };
  return { submit, totals, status, draft, expectFive, pair, portions, approvals };
}

async function chooseSchedule(page: Page) {
  const field = fields(page);
  await field("Order Line").selectOption("2");
  return field("First Service Date");
}

async function saveSchedule(page: Page) {
  await page.getByRole("button", { name: "Save schedule" }).click();
  await expect(page.getByText("Schedule saved.", { exact: true })).toBeVisible();
}

async function browserFrames(page: Page) {
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  );
}

async function withHeldFive(
  page: Page,
  submit: ReturnType<Page["getByRole"]>,
  change: () => Promise<void>,
) {
  const path = SOUP_MENU_PREVIEW_CONTRACT.path;
  const received = Promise.withResolvers<void>();
  const release = Promise.withResolvers<void>();
  await page.route(
    `**${path}`,
    async (route) => {
      try {
        const response = await route.fetch({
          headers: { ...route.request().headers(), connection: "close" },
          maxRedirects: 0,
          maxRetries: 0,
        });
        expect(response.status()).toBe(200);
        expect(await response.json()).toMatchObject({ outcome: "pair", totals: [{ portions: 5 }] });
        received.resolve();
        await release.promise;
        await route.fulfill({ response });
      } catch (error) {
        received.reject(error);
        await route.abort().catch(() => {});
      }
    },
    { times: 1 },
  );

  try {
    await submit.click();
    await received.promise;
    await change();
    const browserResponse = page.waitForResponse(
      (response) => new URL(response.url()).pathname === path,
    );
    release.resolve();
    expect(await (await browserResponse).finished()).toBeNull();
    await browserFrames(page);
  } finally {
    release.resolve();
  }
}

test("cross-tab save clears a visible total while edits and identical saves stay local", async ({
  page,
  context,
  origin,
}) => {
  const errors = observeErrors(page);
  const editor = await context.newPage();
  const editorErrors = observeErrors(editor);
  const preview = await preparePair(page, origin);
  await preview.expectFive();
  await editor.goto(`${origin}/#service-scheduling`);
  const dateField = await chooseSchedule(editor);
  await expect(dateField).toHaveValue(date);

  await dateField.fill(moved);
  await browserFrames(page);
  await expect(preview.totals.getByRole("cell", { name: "5", exact: true })).toBeVisible();
  await dateField.fill(date);
  await saveSchedule(editor);
  await browserFrames(page);
  await expect(preview.totals.getByRole("cell", { name: "5", exact: true })).toBeVisible();

  await dateField.fill(moved);
  await saveSchedule(editor);
  await expect(dateField).toHaveValue(moved);
  await expect(preview.status).toHaveText(remoteNotice);
  await expect(preview.totals).toHaveCount(0);
  await expect(preview.draft).toHaveCount(0);
  await expect(preview.portions).toHaveValue("3");
  await preview.submit.click();
  await expect(preview.status).toContainText("First recipient. No confirmed delivery");
  await expect(preview.totals).toHaveCount(0);
  expect(errors).toEqual([]);
  expect(editorErrors).toEqual([]);
});

test("a real earlier response cannot restore soup totals after a cross-tab save", async ({
  page,
  context,
  origin,
}) => {
  const errors = observeErrors(page);
  const editor = await context.newPage();
  const editorErrors = observeErrors(editor);
  const preview = await preparePair(page, origin);
  await preview.expectFive();
  await editor.goto(`${origin}/#service-scheduling`);
  const dateField = await chooseSchedule(editor);
  await dateField.fill(moved);

  await withHeldFive(page, preview.submit, async () => {
    await saveSchedule(editor);
    await expect(preview.status).toHaveText(remoteNotice);
    await expect(preview.submit).toBeEnabled();
  });
  await expect(preview.status).toHaveText(remoteNotice);
  await expect(preview.draft).toHaveCount(0);
  await expect(preview.totals).toHaveCount(0);
  await preview.submit.click();
  await expect(preview.status).toContainText("First recipient. No confirmed delivery");
  expect(errors).toEqual([]);
  expect(editorErrors).toEqual([]);
});

test("same-tab input, pair toggle and schedule save still clear drafts and discard earlier responses", async ({
  page,
  origin,
}) => {
  const errors = observeErrors(page);
  const preview = await preparePair(page, origin);
  await preview.expectFive();
  await preview.approvals.selectOption([]);
  await expect(preview.totals).toHaveCount(0);
  await expect(preview.status).toBeEmpty();
  await preview.approvals.selectOption(recipe);
  await preview.expectFive();
  await preview.portions.fill("4");
  await expect(preview.totals).toHaveCount(0);
  await preview.portions.fill("3");
  await preview.expectFive();
  await preview.pair.click();
  await expect(preview.totals).toHaveCount(0);
  await preview.pair.click();

  await withHeldFive(page, preview.submit, () => preview.portions.fill(""));
  await expect(preview.draft).toHaveCount(0);
  await expect(preview.totals).toHaveCount(0);
  await expect(preview.status).toBeEmpty();
  await expect(preview.submit).toBeEnabled();
  await preview.portions.fill("3");

  const dateField = await chooseSchedule(page);
  await dateField.fill(moved);
  await withHeldFive(page, preview.submit, async () => {
    await saveSchedule(page);
    await expect(dateField).toHaveValue(moved);
  });
  await expect(preview.draft).toHaveCount(0);
  await expect(preview.totals).toHaveCount(0);
  await expect(preview.status).toBeEmpty();
  await expect(preview.submit).toBeEnabled();
  await preview.submit.click();
  await expect(preview.status).toContainText("First recipient. No confirmed delivery");
  expect(errors).toEqual([]);
});
