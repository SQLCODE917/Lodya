// Run the built ESM adapters outside Playwright's per-worker module transforms.
import assert from "node:assert/strict";
import { once } from "node:events";
import { join } from "node:path";
import { startLodyaRuntime } from "../../../../apps/backend/dist/local-runtime.js";
import { fetchOrders } from "../../../../apps/backend/dist/orders/squarespace.js";
import { readPackageRules } from "../../../../apps/backend/dist/package-rules.js";
import { openDatabase } from "../../../../apps/backend/dist/sqlite/open-database.js";
import { SqliteOrderIntake } from "../../../../apps/backend/dist/sqlite/order-intake.js";
import { createSquarespaceTransport } from "../../fixtures/squarespace/transport.mjs";
import { weeklyOrders } from "../../fixtures/squarespace/variations.mjs";

const [, , scenario, directory] = process.argv;
if (scenario === "reservation") {
  const source = createSquarespaceTransport({
    orderPages: ["packages.json"],
    through: Date.parse("2026-03-01T14:00:00Z"),
  });
  const db = await openDatabase(join(directory, "entitlement.sqlite"));
  try {
    const report = await fetchOrders(new SqliteOrderIntake(db), source, "full");
    source.assertExpected();
    assert.deepEqual(report, {
      pages: 1,
      changed: true,
      added: 1,
      existing: 0,
      testOrders: 0,
      errors: [],
      warnings: [],
    });
  } finally {
    db.close();
  }
} else if (scenario === "week") {
  const source = createSquarespaceTransport({ orders: weeklyOrders() });
  const runtime = await startLodyaRuntime({
    databasePath: join(directory, "week.sqlite"),
    port: 0,
    today: () => "2026-12-16",
    packageRules: await readPackageRules("tools/product/fixtures/package-rules.json"),
    tasting: { freeTastingSku: "TASTE-FREE", oneDayTastingSku: "TASTE-DAY" },
    squarespace: source,
  });
  try {
    process.stdout.write(`${runtime.origin}\n`);
    process.stdin.resume();
    await once(process.stdin, "end");
  } finally {
    await runtime.close();
    source.assertExpected();
  }
} else throw Error("Unknown intake scenario");
