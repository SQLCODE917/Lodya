import { execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { DatabaseSync } from "node:sqlite";
import { expect, test, type Page } from "@playwright/test";

const date = "2027-01-08";
const sku = "PLAN-RESERVE";

function prepare(directory: string) {
  const databasePath = join(directory, "entitlement.sqlite");
  const rulesPath = join(directory, "rules.json");
  execFileSync(
    process.execPath,
    ["tools/product/tests/browser/intake-runtime.mjs", "reservation", directory],
    { env: {} },
  );
  using db = new DatabaseSync(databasePath, { readOnly: true });
  const purchase = db
    .prepare(`
    SELECT l.source_row, l.sku, l.quantity, o.squarespace_id,
      json_extract(r.body,'$.result[0].lineItems[0].id') AS provider_line
    FROM orders o JOIN order_lines l USING(order_number)
    JOIN squarespace_responses r ON r.id=o.response_id
    WHERE o.order_number='401' AND o.origin='squarespace'`)
    .get();
  expect(purchase).toMatchObject({
    sku,
    quantity: 1,
    squarespace_id: "order-401",
    provider_line: "line-401-a",
  });
  const lineId = Number(purchase?.source_row);
  const env = {
    LODYA_DATABASE_PATH: databasePath,
    LODYA_PACKAGE_RULES_FILE: rulesPath,
    LODYA_HOST: "127.0.0.1",
    LODYA_PORT: "0",
  };
  return { databasePath, rulesPath, env, lineId, customerId: `order-line:${lineId}` };
}

type Run = ReturnType<typeof prepare>;
async function withRuntime(
  page: Page,
  run: Run,
  days: number,
  act: (origin: string) => Promise<void>,
) {
  await writeFile(run.rulesPath, JSON.stringify([{ sku, rule: { kind: "fixed", days } }]));
  const child = spawn(
    process.execPath,
    [
      "--import",
      "./tools/product/tests/browser/entitlement-clock.mjs",
      "apps/backend/dist/production.js",
    ],
    {
      env: run.env,
      stdio: ["ignore", "pipe", "pipe"],
    },
  );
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
    await page.goto(`${origin}/#week`);
    await expect(page.locator("#week [data-week-range]")).toHaveText(
      "January 4 – January 11, 2027",
    );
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
  const response = await page.request.post(new URL("/api/dated-demand", page.url()).href, {
    data: { from: date, through: date },
  });
  expect(response.ok()).toBe(true);
  return (await response.json()).preview.demand;
}

test("a changed verified rule requires review throughout the runtime before repair", async ({
  page,
}) => {
  const directory = await mkdtemp(join(tmpdir(), "lodya-entitlement-restart-"));
  try {
    await page.clock.setFixedTime(new Date("2027-01-06T12:00:00Z"));
    const run = prepare(directory);
    const line = page.locator(`[data-line="${run.lineId}"]`);
    const status = page.getByLabel("Schedule status");
    const save = page.getByRole("button", { name: "Save schedule" });

    await withRuntime(page, run, 7, async () => {
      await page.getByRole("searchbox").fill(sku);
      await line.click();
      await expect(page.getByText("7 deliveries", { exact: true })).toBeVisible();
      await page.getByLabel("Customer name").selectOption({ label: "Vale Birch" });
      await page.getByLabel("First delivery").fill(date);
      await page.getByRole("button", { name: "Add to schedule" }).click();
      await expect(page.getByText("Schedule saved.", { exact: true })).toBeVisible();
      expect(await previewDemand(page)).toMatchObject([
        { status: "delivery", mealPlanDay: 1, lineIds: [run.lineId] },
      ]);
    });

    await withRuntime(page, run, 30, async (origin) => {
      await status.selectOption("confirmed");
      await expect(page.getByText("No matching orders.")).toBeVisible();
      await status.selectOption("review");
      await line.click();
      await expect(page.locator("[data-issue]")).toContainText(
        "Saved days conflict with the purchase.",
      );
      await expect(page.getByLabel("First delivery")).toHaveValue(date);
      await expect(page.getByText("30 deliveries", { exact: true })).toBeVisible();
      expect(await previewDemand(page)).toMatchObject([{ status: "empty", lineIds: [] }]);
      const submit = (deliveryAllowance: number) =>
        page.request.put(`${origin}/api/service-schedules`, {
          data: {
            lineId: run.lineId,
            customerId: run.customerId,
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
      expect(await previewDemand(page)).toMatchObject([
        { status: "delivery", mealPlanDay: 1, lineIds: [run.lineId] },
      ]);
      await status.selectOption("confirmed");
      await expect(line).toBeVisible();
    });

    using database = new DatabaseSync(run.databasePath, { readOnly: true });
    expect(
      database
        .prepare(
          "SELECT line_id, customer_id, display_name, first_service_date, delivery_allowance, revision FROM service_schedules JOIN customers USING(customer_id)",
        )
        .get(),
    ).toEqual({
      line_id: run.lineId,
      customer_id: run.customerId,
      display_name: "Vale Birch",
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
