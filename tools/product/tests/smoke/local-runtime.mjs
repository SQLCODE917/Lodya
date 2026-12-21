import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { spawn } from "node:child_process";
import {
  APPROVED_SOUP_CONTRACT,
  SERVICE_PREVIEW_CONTRACT,
  SCHEDULE_DISCOVERY_CONTRACT,
  SOUP_MENU_PREVIEW_CONTRACT,
} from "../../../../packages/core/dist/index.js";
import { exchange } from "./contract-http.mjs";

const directory = mkdtempSync(join(tmpdir(), "lodya-baseline-smoke-"));
const databasePath = join(directory, "lodya.sqlite");
const child = spawn(process.execPath, ["apps/backend/dist/production.js"], {
  cwd: new URL("../../../..", import.meta.url),
  env: {
    ...process.env,
    LODYA_DATABASE_PATH: databasePath,
    LODYA_HOST: "127.0.0.1",
    LODYA_PORT: "0",
  },
  stdio: ["ignore", "pipe", "pipe"],
});

let stderr = "";
child.stderr.setEncoding("utf8");
child.stderr.on("data", (chunk) => {
  stderr += chunk;
});

function waitForOrigin() {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error(`startup timed out: ${stderr}`)), 10_000);
    let stdout = "";
    child.stdout.setEncoding("utf8");
    child.stdout.on("data", (chunk) => {
      stdout += chunk;
      const match = /Lodya listening at (http:\/\/127\.0\.0\.1:\d+)/.exec(stdout);
      if (match?.[1] !== undefined) {
        clearTimeout(timeout);
        resolve(match[1]);
      }
    });
    child.once("exit", (code) => {
      clearTimeout(timeout);
      reject(new Error(`runtime exited before startup with ${code}: ${stderr}`));
    });
  });
}

function waitForExit() {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error("shutdown timed out")), 10_000);
    child.once("exit", (code) => {
      clearTimeout(timeout);
      code === 0 ? resolve() : reject(new Error(`runtime exited with ${code}: ${stderr}`));
    });
  });
}

try {
  const origin = await waitForOrigin();
  const page = await fetch(`${origin}/`);
  assert.equal(page.status, 200);
  const html = await page.text();
  assert.match(html, /<main>/);
  assert.match(html, /Workbook migration/);

  const status = await fetch(`${origin}/api/status`);
  assert.equal(status.status, 200);
  assert.deepEqual(await status.json(), { status: "ready", store: "sqlite", dataState: "empty" });

  assert.deepEqual(
    await exchange(origin, SCHEDULE_DISCOVERY_CONTRACT, {
      search: "",
      status: "all",
      page: 0,
      selectedLineId: null,
    }),
    { customers: [], lines: [], total: 0, page: 0, selected: null },
  );
  const date = "2027-01-08";
  assert.deepEqual(await exchange(origin, APPROVED_SOUP_CONTRACT, date), {
    placements: [],
    prep: [],
  });
  assert.deepEqual(
    await exchange(origin, SERVICE_PREVIEW_CONTRACT, { from: date, through: date }),
    {
      outcome: "ready",
      preview: {
        customers: [],
        lines: [],
        demand: [{ date, customerId: null, lineIds: [], mealPlanDay: null, status: "empty" }],
      },
    },
  );

  assert.deepEqual(
    await exchange(origin, SOUP_MENU_PREVIEW_CONTRACT, {
      lineId: 2,
      date: "2027-01-08",
      weekTwoStart: null,
      weekOneConfirmed: false,
      portions: null,
      weekOneRecipeKeys: [],
      weekTwoRecipeKeys: [],
    }),
    { outcome: "rejected", reason: "Choose an existing Order Line." },
  );

  child.kill("SIGTERM");
  await waitForExit();

  const database = new DatabaseSync(databasePath);
  assert.deepEqual(
    database
      .prepare(
        "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name",
      )
      .all()
      .map(({ name }) => name),
    [
      "approved_soup_placements",
      "customers",
      "editable_settings",
      "menu_assignments",
      "menu_positions",
      "order_lines",
      "orders",
      "recipe_components",
      "recipes",
      "schema_migrations",
      "service_schedules",
      "setting_skus",
      "squarespace_catalog",
      "squarespace_responses",
      "squarespace_sync",
    ],
  );
  assert.equal(database.prepare("SELECT COUNT(*) AS count FROM recipes").get().count, 0);
  assert.equal(database.prepare("SELECT COUNT(*) AS count FROM recipe_components").get().count, 0);
  assert.equal(database.prepare("SELECT COUNT(*) AS count FROM editable_settings").get().count, 0);
  assert.equal(database.prepare("SELECT COUNT(*) AS count FROM setting_skus").get().count, 0);
  assert.equal(database.prepare("SELECT COUNT(*) AS count FROM orders").get().count, 0);
  assert.equal(database.prepare("SELECT COUNT(*) AS count FROM order_lines").get().count, 0);
  assert.equal(database.prepare("SELECT COUNT(*) AS count FROM customers").get().count, 0);
  assert.equal(database.prepare("SELECT COUNT(*) AS count FROM menu_positions").get().count, 0);
  assert.equal(database.prepare("SELECT COUNT(*) AS count FROM menu_assignments").get().count, 0);
  assert.equal(database.prepare("SELECT COUNT(*) AS count FROM service_schedules").get().count, 0);
  assert.equal(
    database.prepare("SELECT COUNT(*) AS count FROM approved_soup_placements").get().count,
    0,
  );
  database.close();
} finally {
  if (child.exitCode === null) child.kill("SIGKILL");
  rmSync(directory, { recursive: true, force: true });
}
