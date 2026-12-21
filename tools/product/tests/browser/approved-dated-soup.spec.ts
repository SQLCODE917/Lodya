import { execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { DatabaseSync } from "node:sqlite";
import { expect, type Page, test } from "@playwright/test";

const date = "2027-01-08";
const recipe = "Synthetic Shared Soup";
const query = {
  date,
  first: { lineId: 2, weekOneConfirmed: true, weekTwoStart: null, portions: 2 },
  second: { lineId: 3, weekOneConfirmed: false, weekTwoStart: date, portions: 3 },
  weekOneRecipeKeys: ["shared"],
  weekTwoRecipeKeys: ["shared"],
};

async function withFixture(run: (databasePath: string) => Promise<void>) {
  const directory = await mkdtemp(join(tmpdir(), "lodya-approved-soup-"));
  const databasePath = join(directory, "lodya.sqlite");
  try {
    const receipt = join(directory, "receipt.json");
    await writeFile(
      receipt,
      JSON.stringify({
        orderNumber: "APPROVED-SOUP-TEST",
        firstName: "Synthetic Buyer",
        createdOn: "2026-12-21T12:00:00.000Z",
        lines: ["FIRST", "SECOND"].map((sku) => ({
          sku,
          quantity: 1,
          productName: "Synthetic package",
        })),
      }),
    );
    expect(
      JSON.parse(
        execFileSync(process.execPath, ["apps/backend/dist/import-orders.js", "manual", receipt], {
          env: { ...process.env, LODYA_DATABASE_PATH: databasePath },
          encoding: "utf8",
        }),
      ),
    ).toEqual({ outcome: "added" });
    {
      using db = new DatabaseSync(databasePath);
      db.exec(`
        INSERT INTO customers (customer_id, display_name, first_source_row, friday)
        VALUES ('first','Synthetic River',2,8), ('second','Synthetic Lake',3,9);
        INSERT INTO service_schedules (line_id,customer_id,first_service_date,delivery_allowance,skipped_dates,revision)
        VALUES (2,'first','2027-01-08',4,'[]',1), (3,'second','2027-01-08',4,'[]',1);
        INSERT INTO recipes (id, source_key, chinese_name, english_name, first_source_row)
        VALUES (1,'shared','合湯','Synthetic Shared Soup',2);
        INSERT INTO recipe_components (recipe_id,source_row,chinese_dish_name,english_dish_name,english_raw_ingredient)
        VALUES (1,2,'合湯','Synthetic Shared Soup','Synthetic ingredient');
        INSERT INTO menu_positions (menu_position_id,customer_id,source_row,position,display_group)
        VALUES ('workbook-soup','first',2,1,1);
        INSERT INTO menu_assignments (menu_position_id,planning_day,dish_name,recipe_id)
        VALUES ('workbook-soup','friday','合湯',1);
      `);
    }
    await run(databasePath);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

async function serve(
  page: Page,
  databasePath: string,
  unit: string,
  run: (origin: string) => Promise<void>,
) {
  const env = {
    ...process.env,
    LODYA_DATABASE_PATH: databasePath,
    LODYA_HOST: "127.0.0.1",
    LODYA_PORT: "0",
    LODYA_SOUP_APPROVAL_UNIT: unit,
  };
  delete env.SQUARESPACE_API_KEY;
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
      const found = /Lodya listening at (http:\/\/127\.0\.0\.1:\d+)/.exec(line)?.[1];
      if (found) {
        origin = found;
        break;
      }
    }
    expect(origin, stderr).not.toBe("");
    await page.goto(`${origin}/#service-scheduling`);
    await run(origin);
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

function approvedRows(databasePath: string) {
  using db = new DatabaseSync(databasePath, { readOnly: true });
  if (!db.prepare("SELECT 1 FROM sqlite_master WHERE name = 'approved_soup_placements'").get())
    return [];
  return db
    .prepare(
      "SELECT service_date, customer_id, recipe_key, portions, unit, order_line_id, schedule_revision FROM approved_soup_placements ORDER BY order_line_id",
    )
    .all();
}

async function preview(page: Page) {
  await page.getByText("Soup menu preview", { exact: true }).click();
  const label = (name: string) => page.getByLabel(name, { exact: true });
  await label("Menu Service Date").fill(date);
  await label("Menu Order Line").selectOption("2");
  await label("Week 1 confirmed for this date").check();
  await label("Confirmed soup portions").fill("2");
  await page.getByText("Preview two recipients", { exact: true }).click();
  await label("Second Menu Order Line").selectOption("3");
  await label("Second Week 2 start date").fill(date);
  await label("Second confirmed soup portions").fill("3");
  await label("Week 1 soups").selectOption("shared");
  await label("Week 2 soups").selectOption("shared");
  await page.getByRole("button", { name: "Preview soup menu" }).click();
  const table = page.getByRole("table", { name: "Soup portion totals" });
  await expect(
    table
      .getByRole("row")
      .filter({ hasText: recipe })
      .getByRole("cell", { name: "5", exact: true }),
  ).toBeVisible();
}

async function workbook(page: Page, origin: string) {
  const json = async (route: string) => (await page.request.get(origin + route)).json();
  return { menus: await json("/api/customer-menus"), prep: await json("/api/production-list") };
}

async function viewApproved(page: Page) {
  for (const [section, summary, caption] of [
    ["Customer Menus", "Approved dated Soup", "Approved Soup placements"],
    ["Production List", "Approved dated Soup prep", "Approved Soup prep"],
  ] as const) {
    await page.getByRole("link", { name: section, exact: true }).click();
    await page.getByText(summary, { exact: true }).click();
    await page.getByLabel("Approved Soup date", { exact: true }).fill(date);
    await page.getByRole("button", { name: "Show approved Soup" }).click();
    const table = page.getByRole("table", { name: caption, exact: true });
    if (section === "Customer Menus") {
      await expect(table.getByRole("row").filter({ hasText: recipe })).toHaveCount(2);
      await expect(table.getByRole("row").filter({ hasText: "Synthetic River" })).toContainText(
        recipe,
      );
      await expect(table.getByRole("row").filter({ hasText: "Synthetic Lake" })).toContainText(
        recipe,
      );
    } else {
      const row = table.getByRole("row").filter({ hasText: recipe });
      await expect(row).toHaveCount(1);
      await expect(row.getByRole("cell", { name: "5", exact: true })).toBeVisible();
      await expect(row.getByRole("cell", { name: "portions", exact: true })).toBeVisible();
    }
  }
}

test("explicit approval persists one placement per recipient and five portions through restart and reapply", async ({
  page,
}) => {
  await withFixture(async (databasePath) => {
    let baseline: Awaited<ReturnType<typeof workbook>>;
    await serve(page, databasePath, "portion", async (origin) => {
      baseline = await workbook(page, origin);
      expect(baseline.prep.lists.friday).toMatchObject([{ dishName: "合湯", quantity: 1 }]);
      expect(baseline.menus.menus.friday[0]).toMatchObject({
        mealPlanDay: 8,
        items: [{ dishName: "合湯" }],
      });
      await preview(page);
      expect(approvedRows(databasePath)).toEqual([]);
      const approve = page.getByRole("button", { name: "Approve Soup placements" });
      await expect(approve).toBeVisible();
      await approve.click();
      await expect(page.getByText("Soup placements approved.", { exact: true })).toBeVisible();
      expect(approvedRows(databasePath)).toEqual([
        {
          service_date: date,
          customer_id: "first",
          recipe_key: "shared",
          portions: 2,
          unit: "portion",
          order_line_id: 2,
          schedule_revision: 1,
        },
        {
          service_date: date,
          customer_id: "second",
          recipe_key: "shared",
          portions: 3,
          unit: "portion",
          order_line_id: 3,
          schedule_revision: 1,
        },
      ]);
      await viewApproved(page);
      expect(await workbook(page, origin)).toEqual(baseline);
    });

    await serve(page, databasePath, "portion", async (origin) => {
      const saved = approvedRows(databasePath);
      await viewApproved(page);
      await page.getByRole("link", { name: "Service Scheduling", exact: true }).click();
      await preview(page);
      await page.getByRole("button", { name: "Approve Soup placements" }).click();
      await expect(
        page.getByText("Soup placements were already approved.", { exact: true }),
      ).toBeVisible();
      expect(approvedRows(databasePath)).toEqual(saved);
      expect(saved).toHaveLength(2);
      expect(await workbook(page, origin)).toEqual(baseline);
    });
  });
});

test("the runtime declines approval for stale schedules, incomplete portions or an absent mapping", async ({
  page,
}) => {
  await withFixture(async (databasePath) => {
    let review = "";
    const approve = async (origin: string, data: unknown) => {
      const response = await page.request.post(origin + "/api/approve-soup-menu", { data });
      expect(await response.json()).toMatchObject({ outcome: "rejected" });
      expect(approvedRows(databasePath)).toEqual([]);
    };
    await serve(page, databasePath, "portion", async (origin) => {
      const result = await (
        await page.request.post(origin + "/api/soup-menu-preview", { data: query })
      ).json();
      expect(result.totals).toMatchObject([{ portions: 5 }]);
      expect(result.approval).toEqual(expect.any(String));
      review = result.approval;
      await approve(origin, {
        query: { ...query, second: { ...query.second, portions: null } },
        review,
      });
      const saved = await page.request.put(origin + "/api/service-schedules", {
        data: {
          lineId: 3,
          customerId: "second",
          firstServiceDate: "2027-01-09",
          deliveryAllowance: 4,
          skippedDates: [],
          expectedRevision: 1,
        },
      });
      expect(await saved.json()).toMatchObject({ outcome: "saved" });
      await approve(origin, { query, review });
      const restored = await page.request.put(origin + "/api/service-schedules", {
        data: {
          lineId: 3,
          customerId: "second",
          firstServiceDate: date,
          deliveryAllowance: 4,
          skippedDates: [],
          expectedRevision: 2,
        },
      });
      expect(await restored.json()).toMatchObject({ outcome: "saved" });
      await approve(origin, { query, review });
      const current = await (
        await page.request.post(origin + "/api/soup-menu-preview", { data: query })
      ).json();
      expect(current.approval).toEqual(expect.any(String));
      expect(current.approval).not.toEqual(review);
      review = current.approval;
    });

    await serve(page, databasePath, "", async (origin) => {
      await preview(page);
      await expect(page.getByRole("button", { name: "Approve Soup placements" })).toHaveCount(0);
      await approve(origin, { query, review });
    });
  });
});
