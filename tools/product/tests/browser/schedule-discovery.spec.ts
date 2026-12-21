import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { DatabaseSync } from "node:sqlite";
import { expect, test, type Page } from "@playwright/test";
import { seedScheduleDiscovery } from "./schedule-discovery-fixture.mjs";

test.setTimeout(90_000);

const date = "2027-01-08";
const overlapping = "First recipient. Overlapping schedules require review for this Service Date.";

async function withRuntime(
  page: Page,
  run: (origin: string, databasePath: string) => Promise<void>,
) {
  const directory = await mkdtemp(join(tmpdir(), "lodya-discovery-"));
  try {
    const databasePath = await seedScheduleDiscovery(directory);
    const env = {
      ...process.env,
      LODYA_DATABASE_PATH: databasePath,
      LODYA_HOST: "127.0.0.1",
      LODYA_PORT: "0",
    };
    delete env.SQUARESPACE_API_KEY;
    const child = spawn(process.execPath, ["apps/backend/dist/production.js"], {
      env,
      stdio: ["ignore", "pipe", "pipe"],
    });
    const exited = once(child, "exit");
    const lines = createInterface({ input: child.stdout });
    try {
      let origin = "";
      for await (const line of lines) {
        const match = /Lodya listening at (http:\/\/127\.0\.0\.1:\d+)/.exec(line);
        if (match?.[1]) {
          origin = match[1];
          break;
        }
      }
      expect(origin).not.toBe("");
      await run(origin, databasePath);
    } finally {
      await page.context().close();
      lines.close();
      child.kill("SIGTERM");
      const [code] = await exited;
      expect(code).toBe(0);
      using database = new DatabaseSync(databasePath, { readOnly: true });
      expect(database.prepare("SELECT count(*) AS count FROM menu_assignments").get()).toEqual({
        count: 0,
      });
    }
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

async function previewDemand(page: Page) {
  await page.getByLabel("Demand from").fill(date);
  await page.getByLabel("Demand through").fill(date);
  const response = page.waitForResponse(
    (res) => new URL(res.url()).pathname === "/api/dated-demand",
  );
  await page.getByRole("button", { name: "Preview demand" }).click();
  const value = await (await response).json();
  await expect(page.getByText("Preview updated.", { exact: true })).toBeVisible();
  return value.preview.demand;
}

test("baseline preserves dated delivery across unrelated rows and catches an unselected overlap", async ({
  page,
}) => {
  await withRuntime(page, async (origin, path) => {
    // The separate, eager Order Ledger view builds thousands of unrelated cells.
    await page.route("**/api/orders", (route) => route.abort());
    await page.goto(`${origin}/#service-scheduling`);
    const before = await previewDemand(page);
    expect(before.map((row: { status: string }) => row.status)).toEqual(["delivery", "delivery"]);

    await page.getByRole("button", { name: "Next lines" }).click();
    await expect(page.getByText("26–50 of 5302")).toBeVisible();
    await page.getByRole("searchbox", { name: "Find orders" }).fill("unknown-à");
    await expect(page.getByRole("table", { name: "Unresolved Order Lines" })).toContainText(
      "UNKNOWN-À",
    );
    {
      using database = new DatabaseSync(path);
      database.exec(`INSERT INTO order_lines (source_row,order_number,quantity,product_name,sku)
        VALUES (5304,'DISC-5303',1,'Unrelated synthetic package','LATER-UNSCHEDULED')`);
    }
    expect(await previewDemand(page)).toEqual(before);

    await page.getByText("Soup menu preview", { exact: true }).click();
    const label = (name: string) => page.getByLabel(name, { exact: true });
    await label("Menu Service Date").fill(date);
    await label("Menu Order Line").selectOption("2");
    await label("Week 1 confirmed for this date").press("Space");
    await label("Confirmed soup portions").fill("2");
    await page.getByText("Preview two recipients", { exact: true }).click();
    await label("Second Menu Order Line").selectOption("5302");
    await label("Second Week 2 start date").fill(date);
    await label("Second confirmed soup portions").fill("3");
    await label("Week 1 soups").selectOption("fixture-soup");
    await label("Week 2 soups").selectOption("fixture-soup");
    const submit = page.getByRole("button", { name: "Preview soup menu" });
    const totals = page.getByRole("table", { name: "Soup portion totals" });
    await submit.click();
    await expect(totals.getByRole("cell", { name: "5", exact: true })).toBeVisible();

    {
      using database = new DatabaseSync(path);
      database
        .prepare("UPDATE service_schedules SET first_service_date = ? WHERE line_id = 3")
        .run(date);
    }
    await previewDemand(page);
    await submit.click();
    await expect(page.getByText(overlapping, { exact: true })).toBeVisible();
    await expect(totals).toHaveCount(0);
    await expect(page.getByRole("table", { name: "Dated meal demand" })).toContainText(
      "Overlapping schedules",
    );
  });
});

test("bounded discovery reaches a historical unknown and a late exact Soup selection", async ({
  page,
}) => {
  await withRuntime(page, async (origin) => {
    // The separate, eager Order Ledger view builds thousands of unrelated cells.
    await page.route("**/api/orders", (route) => route.abort());
    await page.goto(`${origin}/#service-scheduling`);
    await expect(page.getByText("1–25 of 5302")).toBeVisible({ timeout: 20_000 });
    await page.getByRole("searchbox", { name: "Find orders" }).fill("unknown-à");
    const editor = page.getByLabel("Order Line", { exact: true });
    await editor.selectOption("5303");
    await expect(page.getByRole("table", { name: "Unresolved Order Lines" })).toContainText(
      "UNKNOWN-À",
    );

    await page.getByText("Soup menu preview", { exact: true }).click();
    const search = page.getByRole("searchbox", { name: "Find menu Order Line", exact: true });
    await expect(search).toBeVisible();
    const pageRead = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === "/api/schedule-discovery" &&
        response.request().postDataJSON().search === "5302",
    );
    await search.fill("5302");
    expect(
      (await (await pageRead).json()).lines.map((line: { lineId: number }) => line.lineId),
    ).toEqual([5302]);
    const options = page.getByLabel("Menu Order Line", { exact: true });
    await expect(options.locator("option").nth(1)).toHaveAttribute("value", "5302");
    await expect(options.locator("option")).toHaveCount(2);
    await options.selectOption("5302");
    await expect(options).toHaveValue("5302");
  });
});
