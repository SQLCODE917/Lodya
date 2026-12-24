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
  ORDER_LEDGER_CONTRACT,
  FETCH_ORDERS_CONTRACT,
  RUNTIME_STATUS_CONTRACT,
  SCHEDULE_DISCOVERY_CONTRACT,
  SAVE_SERVICE_SCHEDULE_CONTRACT,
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
    const search = page.locator("#orders").getByRole("searchbox");
    for (const name of ["indigo   moss", "GLEN BAY", "Nova Fern", "Vale Birch"]) {
      await search.fill(name);
      await expect(rows("403")).toHaveCount(2);
    }
    await search.fill("403");
    await expect(ledger).toHaveCount(2);
    await expect(ledger.first()).toContainText("Nova Fern");
    await expect(ledger.first()).not.toContainText("0112");
    await expect(ledger.last()).toContainText("Vale Birch");
    await expect(ledger.last()).toContainText("0112");
    const dialog = page.getByRole("dialog");
    const details = ledger.first().getByRole("button");
    await details.focus();
    await page.keyboard.press("Enter");
    await expect(dialog).toBeVisible();
    for (const text of [
      "Indigo Moss",
      "Glen Bay",
      "Nova Fern",
      "buyer5@example.test",
      "nova@example.test",
      "11 Example Court",
      "9 Example Court",
      "5 Sample Lane",
      "PAID",
      "PENDING",
    ])
      await expect(dialog).toContainText(text);
    await expect(dialog).not.toContainText("vale@example.test");
    await page.keyboard.press("Escape");
    await expect(details).toBeFocused();
    await ledger.last().getByRole("button").click();
    await expect(dialog).toContainText("12 Example Court");
    await expect(dialog).toContainText("vale@example.test");
    await dialog.getByRole("button", { name: "Close" }).click();
    await search.fill("201");
    await expect(rows("201").first()).toContainText("2026-02-16");
    await expect(rows("201").last()).toContainText("2026-02-19");
    await search.fill("202");
    await expect(rows("202").first()).toContainText("Review weekday");
    await rows("202").first().getByRole("button").click();
    await expect(dialog).toContainText("Checkout · Delivery Day Next Week");
    await expect(dialog).toContainText("Line · Delivery Day Next Week");
    await expect(dialog).toContainText("Thursday");
    await expect(dialog).toContainText("Monday");
    await page.keyboard.press("Escape");
    await expect(rows("202").last()).toContainText("Monday");
    await expect(rows("202").last()).toContainText("2026-02-16");
    await search.fill("");
    await expect(rows("302")).toContainText("2026-02-28");
    await page.getByText("2 warnings", { exact: true }).click();
    await expect(page.getByText(/deliveryDayNextWeek: conflicting answers/)).toBeVisible();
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
    await expect(week.getByLabel("Delivery date")).toHaveValue("2026-04-06");
    await expect(week.getByText("7 deliveries")).toBeVisible();
    await week.getByLabel("Meal day", { exact: true }).fill("1");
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
    await expect(value("07")).toBeEmpty();
    for (const [i, date] of ["07", "08", "09", "10", "11", "13"].entries()) {
      await cell(date).click();
      await cell(date)
        .getByRole("textbox")
        .fill(String(i + 2));
      await cell(date).getByRole("textbox").press("Enter");
      await expect(value(date)).toHaveText(String(i + 2));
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

test("a delayed real pre-sync ledger cannot replace a refreshed gift or close its details", async ({
  page,
}) => {
  await session("SIGINT", async (url) => {
    let allowSync!: () => void;
    const firstRead = new Promise<void>((resolve) => {
      allowSync = resolve;
    });
    let release!: () => void;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route(`**${FETCH_ORDERS_CONTRACT.path}`, async (route) => {
      await firstRead;
      await route.continue();
    });
    await page.route(
      `**${ORDER_LEDGER_CONTRACT.path}`,
      async (route) => {
        const response = await route.fetch();
        expect(await response.json()).toEqual({ orders: [], page: 0, total: 0 });
        allowSync();
        await held;
        await route.fulfill({ response });
      },
      { times: 1 },
    );
    try {
      await page.goto(url);
      await expect(page.locator("#orders tbody tr")).toHaveCount(19);
      const search = page.locator("#orders").getByRole("searchbox");
      await search.fill("Vale Birch");
      await expect(page.locator("#orders tbody tr td:first-child")).toHaveText([
        "401",
        "403",
        "403",
        "404",
      ]);
      await page
        .getByRole("button", { name: /Details for order 403,/ })
        .last()
        .click();
      const dialog = page.getByRole("dialog");
      await expect(dialog).toContainText("vale@example.test");
      const late = page.waitForResponse(
        (r) => new URL(r.url()).pathname === ORDER_LEDGER_CONTRACT.path,
      );
      release();
      await (await late).finished();
      await page.evaluate(
        () =>
          new Promise<void>((done) =>
            requestAnimationFrame(() => requestAnimationFrame(() => done())),
          ),
      );
      await expect(dialog).toContainText("vale@example.test");
      await expect(search).toHaveValue("Vale Birch");
      await expect(page.locator("#orders tbody tr td:first-child")).toHaveText([
        "401",
        "403",
        "403",
        "404",
      ]);
      await expect(dialog).toContainText("Order #403");
    } finally {
      release();
      allowSync();
    }
  });
});

test("a held search reply cannot replace a newer successful search", async ({ page }) => {
  await session("SIGINT", async (url) => {
    await page.goto(url);
    const rows = page.locator("#orders tbody tr");
    await expect(rows).toHaveCount(19);
    const search = page.locator("#orders").getByRole("searchbox");
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    let ready!: () => void;
    const held = new Promise<void>((resolve) => {
      ready = resolve;
    });
    await page.route(
      `**${ORDER_LEDGER_CONTRACT.path}`,
      async (route) => {
        const response = await route.fetch();
        expect(
          (await response.json()).orders.map((order: { orderNumber: string }) => order.orderNumber),
        ).toEqual(["201"]);
        ready();
        await gate;
        await route.fulfill({ response });
      },
      { times: 1 },
    );
    try {
      await search.fill("201");
      await held;
      await search.fill("403");
      await expect(rows.first()).toContainText("Nova Fern");
      const late = page.waitForResponse(
        (r) => new URL(r.url()).pathname === ORDER_LEDGER_CONTRACT.path,
      );
      release();
      await (await late).finished();
      await page.evaluate(
        () =>
          new Promise<void>((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
          ),
      );
      await expect(rows.last()).toContainText("Vale Birch");
      await expect(search).toHaveValue("403");
    } finally {
      release();
    }
  });
});

test("ending and resuming scheduling updates both tabs without losing saved meals", async ({
  page,
}) => {
  await session("SIGTERM", async (url) => {
    const address = url.replace("#orders", "#week");
    await page.goto(address);
    const week = page.locator("#week");
    await expect(page.locator("#order-fetch-progress")).toBeHidden();
    const search = week.getByRole("searchbox");
    await search.fill("Indigo Moss");
    await week.getByRole("button", { name: /#403.*PLAN-DAILY/ }).click();
    await week.getByLabel("Customer name").selectOption({ label: "Nova Fern" });
    await week.getByLabel("Meal day", { exact: true }).fill("1");
    await week.getByRole("button", { name: "Add to schedule" }).click();
    const row = week.getByRole("row", { name: /Nova Fern/ });
    const first = row.locator('[data-field-key="2026-04-06"] [data-cell-value]');
    await expect(first).toHaveText("1");
    const second = await page.context().newPage();
    try {
      await second.goto(address);
      const other = second.locator("#week").getByRole("row", { name: /Nova Fern/ });
      await expect(other).toBeVisible();
      const next = week.getByRole("button", { name: "Next week" });
      await next.click();
      await next.click();
      await expect(week.locator("[data-week-range]")).toContainText("April 20");
      await expect(row.locator("[data-cell-value]")).toHaveText(Array(7).fill(""));
      const end = row.getByRole("button", { name: "End scheduling for Nova Fern" });
      const tip = page.getByRole("tooltip");
      await end.hover();
      await expect(tip).toContainText("Scheduled meals and delivery history stay intact.");
      await page.keyboard.press("Escape");
      await expect(tip).toBeHidden();
      await page.mouse.move(0, 0);
      await end.focus();
      await expect(tip).toBeVisible();
      await expect(end).toHaveAccessibleDescription(/Scheduled meals/);
      await tip.click();
      await expect(end).toBeEnabled();
      await expect(tip).toBeHidden();
      let finish!: () => void;
      const hold = new Promise<void>((resolve) => {
        finish = resolve;
      });
      let attempts = 0;
      await page.route(`**${SAVE_SERVICE_SCHEDULE_CONTRACT.path}`, async (route) => {
        if (++attempts === 1) {
          await hold;
          return route.abort();
        }
        return route.continue();
      });
      await end.click();
      await expect(end).toBeDisabled();
      await expect(end).toHaveAttribute("aria-busy", "true");
      await expect(end).toHaveCSS("cursor", "progress");
      await expect(tip).toBeHidden();
      await end.evaluate((b) => (b as HTMLButtonElement).click());
      finish();
      await expect(week.locator("[data-week-message]")).toContainText("Could not confirm");
      await expect(end).toBeEnabled();
      await expect(end).not.toHaveAttribute("aria-busy", "true");
      expect(attempts).toBe(1);
      await end.click();
      await expect(row).toHaveCount(0);
      await expect(other.getByRole("button", { name: /Resume scheduling/ })).toBeVisible();
      await expect(other.locator('[data-field-key="2026-04-06"] [data-cell-value]')).toHaveText(
        "1",
      );
      await page.reload();
      await expect(first).toHaveText("1");
      await next.click();
      await expect(week.locator("[data-week-grid]")).toContainText("No scheduled deliveries");
      await search.fill("403");
      await week.getByRole("button", { name: /PLAN-DAILY.*Resume scheduling/ }).click();
      await expect(row).toHaveCount(1);
      await expect(row.locator("[data-cell-value]")).toHaveText(Array(7).fill(""));
      await expect(other.getByRole("button", { name: /End scheduling/ })).toBeVisible();
      await week.getByRole("button", { name: "Today", exact: true }).click();
      await expect(first).toHaveText("1");
    } finally {
      await second.close();
    }
  });
});
