import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { DatabaseSync } from "node:sqlite";
import { expect, test } from "@playwright/test";

import {
  EMPTY_RUNTIME_STATUS,
  RUNTIME_STATUS_CONTRACT,
  SCHEDULE_DISCOVERY_CONTRACT,
} from "../../../../packages/core/dist/index.js";

async function session(
  signal: "SIGINT" | "SIGTERM",
  act: ((url: string) => Promise<void>) | null,
  fault: "listen" | "refresh" | "" = "",
) {
  const root = await mkdtemp(join(tmpdir(), "lodya-demo-test-"));
  try {
    const sentinel = join(root, "kitchen.sqlite");
    {
      using db = new DatabaseSync(sentinel);
      db.exec("CREATE TABLE sentinel (value TEXT); INSERT INTO sentinel VALUES ('keep')");
    }
    const before = await readFile(sentinel);
    const child = spawn(
      process.execPath,
      [
        "--import",
        "./tools/product/tests/browser/demo-offline.mjs",
        "tools/product/demo/kitchen.mjs",
      ],
      {
        env: {
          TMPDIR: root,
          TEMP: root,
          TMP: root,
          DEMO_FAULT: fault,
          LODYA_DATABASE_PATH: sentinel,
          LODYA_PACKAGE_RULES_FILE: join(root, "missing.json"),
          LODYA_HOST: "invalid.example.test",
          LODYA_PORT: "invalid",
          SQUARESPACE_API_KEY: "unused-test-key",
          LODYA_FREE_TASTING_SKU: "unused",
          LODYA_ONE_DAY_TASTING_SKU: "unused",
          LODYA_TIME_ZONE: "invalid",
        },
        stdio: ["ignore", "pipe", "pipe"],
      },
    );
    const exited = once(child, "exit");
    let stderr = "";
    child.stderr.setEncoding("utf8").on("data", (part) => {
      stderr += part;
    });
    const lines = createInterface({ input: child.stdout });
    try {
      const { value: notice } = await lines[Symbol.asyncIterator]().next();
      if (act === null) {
        expect(notice).toBeUndefined();
        await exited;
      } else {
        expect(notice, stderr).toMatch(/fictional.*discard/i);
        const url = notice.match(/http:\/\/127\.0\.0\.1:\d+\/#orders/)?.[0];
        expect(url).toBeTruthy();
        expect(await readdir(root)).toHaveLength(2);
        await act(url);
      }
    } finally {
      lines.close();
      if (child.exitCode === null) child.kill(signal);
      const [code] = await exited;
      expect(await readdir(root)).toEqual(["kitchen.sqlite"]);
      expect((await readFile(sentinel)).equals(before)).toBe(true);
      expect(code, stderr).toBe(fault ? 1 : 0);
    }
    if (fault)
      expect(stderr.trim()).toBe(
        fault === "listen"
          ? "Kitchen demo failed to start."
          : "Kitchen demo detected an unexpected provider request.",
      );
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

test("the offline kitchen schedules the selected gift, keeps skips on reload and resets on restart", async ({
  page,
}) => {
  const external: string[] = [];
  await page.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.hostname === "127.0.0.1") return route.continue();
    external.push(url.hostname);
    return route.abort();
  });
  const week = page.locator("#week");
  const status = page.locator("#order-fetch-status");
  const ledger = page.locator("#orders tbody tr");
  const open = async (url: string) => {
    const ready = await page.request.get(new URL(RUNTIME_STATUS_CONTRACT.path, url).href);
    expect(await ready.json()).toEqual(EMPTY_RUNTIME_STATUS);
    await page.goto(url);
    await expect(status).toContainText(
      "14 orders added · 1 test order skipped · 9 products · 9 inventory records",
    );
    await expect(ledger).toHaveCount(19);
    const rows = (name: string) =>
      ledger.filter({ has: page.getByRole("cell", { name, exact: true }) });
    await expect(rows("403")).toHaveCount(2);
    const columns = await page.locator("#orders thead th").allTextContents();
    const values = (column: string, number = "403") =>
      rows(number).locator(`td:nth-child(${columns.indexOf(column) + 1})`);
    await expect(values("healthyMealsDeliveryDate", "201")).toHaveText([
      "2026-02-16",
      "2026-02-19",
    ]);
    await expect(values("deliveryDayNextWeek", "202")).toHaveText(["—", "Monday"]);
    await expect(values("healthyMealsDeliveryDate", "202")).toHaveText(["—", "2026-02-16"]);
    await expect(values("freeTastingDeliveryDate", "302")).toHaveText("2026-02-28");
    await page.getByText("2 warnings", { exact: true }).click();
    await expect(page.getByText(/deliveryDayNextWeek: conflicting answers/)).toBeVisible();
    await expect(values("firstName")).toHaveText(["Nova", "Nova"]);
    await expect(values("lastName")).toHaveText(["Fern", "Fern"]);
    await expect(values("phone")).toHaveText(["", ""]);
    await expect(values("subscriptionCustomerName")).toHaveText(["Nova Fern", "Vale Birch"]);
    await page.getByRole("navigation").getByRole("link", { name: "Weekly schedule" }).click();
    await expect(week.locator("[data-week-range]")).toHaveText("April 6 – April 13, 2026");
    await expect(week.getByText(/No scheduled deliveries this week/)).toBeVisible();
  };
  await session("SIGINT", async (url) => {
    await open(url);
    const search = week.getByRole("searchbox");
    await search.fill("PLAN-RESERVE");
    await week.getByRole("button", { name: /#401.*PLAN-RESERVE/ }).click();
    await expect(week.getByText("30 deliveries")).toBeVisible();
    await search.fill("PLAN-BALANCE");
    await expect(week.getByRole("button", { name: /#402.*Payment only/ })).toBeDisabled();
    const daily = week.getByRole("button", { name: /#403.*PLAN-DAILY/ });
    for (const name of ["Glen Bay", "Nova Fern", "Vale Birch", "Indigo Moss"]) {
      const updated = page.waitForResponse(
        (r) => new URL(r.url()).pathname === SCHEDULE_DISCOVERY_CONTRACT.path,
      );
      await search.fill(name);
      await updated;
      await expect(daily).toBeVisible();
      await expect(week.getByRole("button", { name: /#403.*PLAN-REVIEW/ })).toBeVisible();
    }
    await expect(week.getByRole("button", { name: /#303/ })).toBeVisible();
    await daily.click();
    await week.getByLabel("Customer name").selectOption({ label: "Nova Fern" });
    await expect(week.getByLabel("First delivery")).toHaveValue("2026-04-06");
    await expect(week.getByText("7 deliveries")).toBeVisible();
    await week.getByRole("button", { name: "Add to schedule" }).click();
    const row = week.getByRole("row", { name: /Nova Fern/ });
    const cell = (day: string) => row.locator(`[data-field-key="2026-04-${day}"]`);
    const value = (day: string) => cell(day).locator("[data-cell-value]");
    async function verifyWeek(skipped: boolean) {
      await expect(row).toContainText("#403 · 7 days");
      await expect(value("06")).toHaveText("1");
      await expect(value("07")).toHaveText(skipped ? "" : "2");
      await expect(value("08")).toHaveText(skipped ? "2" : "3");
      await expect(row.getByLabel("No Sunday service")).toBeEmpty();
      await expect(value("13")).toHaveText(skipped ? "6" : "7");
      await week.getByRole("button", { name: "Next week" }).click();
      await expect(value("13")).toHaveText(skipped ? "6" : "7");
      await expect(value("14")).toHaveText(skipped ? "7" : "");
    }
    await verifyWeek(false);
    await week.getByRole("button", { name: "Previous week" }).click();
    await cell("07").click();
    await page.keyboard.press("Delete");
    await page.keyboard.press("Tab");
    await expect(value("13")).toHaveText("6");
    await page.reload();
    await expect(status).toContainText("No new orders");
    await verifyWeek(true);
    await week.getByRole("button", { name: "Plan", exact: true }).click();
    await expect(page.locator("[data-plan-result]")).toContainText("not implemented");
    await page.getByRole("navigation").getByRole("link", { name: "Production List" }).click();
    await expect(page.getByRole("heading", { name: "No approved menu" })).toBeVisible();
    await page.goto(url);
    await expect(ledger).toHaveCount(19);
  });
  await session("SIGTERM", open);
  expect(external).toEqual([]);
});

test("a failed listener leaves no session files", async () => {
  await session("SIGTERM", null, "listen");
});

test("a cached catalog cannot hide a rejected demo request", async ({ page }) => {
  await session(
    "SIGTERM",
    async (url) => {
      await page.goto(url);
      const status = page.locator("#order-fetch-status");
      await expect(status).toContainText("9 products");
      await page.reload();
      await expect(status).toContainText("Using saved products and inventory.");
    },
    "refresh",
  );
});
