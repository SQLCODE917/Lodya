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
    const child = spawn(
      process.execPath,
      [
        "--import",
        "./tools/product/tests/browser/entitlement-clock.mjs",
        "apps/backend/dist/production.js",
      ],
      {
        env,
        stdio: ["ignore", "pipe", "pipe"],
      },
    );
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
  const response = await page.request.post(new URL("/api/dated-demand", page.url()).href, {
    data: { from: date, through: date },
  });
  expect(response.ok()).toBe(true);
  return (await response.json()).preview;
}

test("baseline preserves dated delivery across unrelated rows and catches an unselected overlap", async ({
  page,
}) => {
  await withRuntime(page, async (origin, path) => {
    await page.goto(`${origin}/#week`);
    const before = await previewDemand(page);
    expect(before.demand).toMatchObject([{ lineId: 2 }, { lineId: 5302 }]);

    const status = page.getByLabel("Schedule status");
    await status.selectOption("review");
    await expect(page.locator("[data-line]")).toHaveCount(25);
    const first = await page.locator("[data-line]").first().getAttribute("data-line");
    await page.getByRole("button", { name: "More matches" }).click();
    await expect(page.locator("[data-line]").first()).not.toHaveAttribute("data-line", first ?? "");
    const search = page.getByRole("searchbox");
    await search.fill("unknown-à");
    await expect(page.locator('[data-line="5303"]')).toContainText("UNKNOWN-À");
    await status.selectOption("all");
    await search.fill("5302");
    await expect(page.locator("[data-line]").first()).toHaveAttribute("data-line", "5302");
    expect(await previewDemand(page)).toEqual(before);
    {
      using database = new DatabaseSync(path);
      database.exec(`INSERT INTO order_lines (source_row,order_number,quantity,product_name,sku)
        VALUES (5304,'DISC-5303',1,'Unrelated synthetic package','LATER-UNSCHEDULED')`);
    }
    expect(await previewDemand(page)).toEqual(before);

    {
      using database = new DatabaseSync(path);
      database.prepare("UPDATE schedule_days SET service_date = ? WHERE line_id = 3").run(date);
    }
    expect(await previewDemand(page)).toMatchObject({
      overlaps: [{ date, lineIds: [2, 3] }],
      demand: [{ lineId: 5302 }],
    });
  });
});
