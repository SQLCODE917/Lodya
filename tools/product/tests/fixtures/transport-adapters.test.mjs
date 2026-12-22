import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { beforeEach, test } from "node:test";
import { isDeepStrictEqual } from "node:util";
import { syncCatalog } from "../../../../apps/backend/dist/orders/catalog.js";
import { fetchOrders } from "../../../../apps/backend/dist/orders/squarespace.js";
import { SqliteCatalog } from "../../../../apps/backend/dist/sqlite/catalog.js";
import { runMigrations } from "../../../../apps/backend/dist/sqlite/migrations.js";
import { SqliteOrderIntake } from "../../../../apps/backend/dist/sqlite/order-intake.js";
import { readPage } from "../../fixtures/squarespace/pages.mjs";
import { createSquarespaceTransport } from "../../fixtures/squarespace/transport.mjs";
import { blockNetwork } from "./offline.mjs";

beforeEach(blockNetwork);

test("an interrupted window retains purchases and resumes from the last complete checkpoint after reopening SQLite", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "lodya-transport-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const start = Date.parse("2026-02-11T14:02:00Z");
  const interrupted = Date.parse("2026-02-14T15:00:00Z");
  const restart = interrupted + 60_000;
  const empty = restart + 60_000;
  const full = Date.parse("2026-02-15T15:00:00Z");
  const transport = createSquarespaceTransport({
    orderPages: ["weekdays.json", "people.json"],
    pageSize: 3,
    through: start,
  });
  t.after(() => transport.assertExpected());
  t.mock.timers.enable({ apis: ["Date"], now: start });
  const path = join(dir, "kitchen.sqlite");
  let archived;
  async function attempt(time, mode, lower, expected, identities, checkpoint) {
    t.mock.timers.setTime(time);
    transport.advanceTo(time);
    const db = new DatabaseSync(path);
    try {
      runMigrations(db);
      const store = new SqliteOrderIntake(db);
      const offset = transport.requests.length;
      const report = await fetchOrders(store, transport, mode);
      transport.assertExpected();
      assert.ok(
        isDeepStrictEqual(report, {
          errors: [],
          warnings: [],
          changed: expected.added > 0,
          ...expected,
        }),
        "unexpected sync report",
      );
      const trace = transport.requests.slice(offset);
      assert.equal(trace.length, expected.pages + (expected.failure ? 1 : 0));
      for (const [i, request] of trace.entries()) {
        assert.equal(request.operation, "getOrders");
        assert.equal(request.page, i + 1);
        assert.equal(request.kind, i > 0 ? "continuation" : lower === null ? "full" : "window");
        assert.equal(request.outcome, i === expected.pages ? "PLANNED_FAILURE" : "OK");
        if (request.kind === "window") {
          assert.ok(
            request.modifiedAfter === lower && request.modifiedBefore === time,
            "wrong sync window",
          );
        }
      }
      assert.ok(store.lastSync() === checkpoint, "wrong saved checkpoint");
      const saved = db
        .prepare("SELECT order_number, squarespace_id FROM orders ORDER BY order_number")
        .all();
      assert.ok(
        isDeepStrictEqual(
          saved.map((row) => [row.order_number, row.squarespace_id]),
          identities.map((n) => [String(n), `order-${n}`]),
        ),
        "purchase identities changed",
      );
      const responses = db.prepare("SELECT id,body FROM squarespace_responses ORDER BY id").all();
      const records = responses.flatMap((row) => JSON.parse(row.body).result);
      assert.ok(
        records.some(
          (order) =>
            order.orderNumber === "203" && order.providerExtension?.source === "sample-store",
        ),
        "archive lost provider metadata",
      );
      if (time === interrupted) archived = responses;
      if (time === restart) {
        // Replaying page one with a different cursor only adds the missing second page.
        assert.equal(responses.length, archived.length + 1);
        assert.ok(isDeepStrictEqual(responses.slice(0, -1), archived), "archive changed on replay");
        assert.ok(JSON.parse(responses.at(-1).body).result[0].orderNumber === "302");
      }
    } finally {
      db.close();
    }
  }

  const first = [201, 202, 203];
  const lower = Date.parse("2026-02-11T13:57:00Z");
  await attempt(
    start,
    "incremental",
    null,
    {
      pages: 1,
      added: 3,
      existing: 0,
      testOrders: 0,
      warnings: ["response 1 result[1]: lineItems[0].deliveryDayNextWeek: conflicting answers"],
    },
    first,
    start,
  );
  transport.failOnce("getOrders", 2);
  await attempt(
    interrupted,
    "incremental",
    lower,
    { pages: 1, added: 1, existing: 1, testOrders: 1, failure: "Squarespace HTTP 503 on page 2" },
    [...first, 301],
    start,
  );
  const resumed = [...first, 301, 302];
  await attempt(
    restart,
    "incremental",
    lower,
    { pages: 2, added: 1, existing: 2, testOrders: 1 },
    resumed,
    restart,
  );
  await attempt(
    empty,
    "incremental",
    Date.parse("2026-02-14T14:56:00Z"),
    { pages: 1, added: 0, existing: 0, testOrders: 0 },
    resumed,
    empty,
  );
  await attempt(
    full,
    "full",
    null,
    { pages: 3, added: 1, existing: 5, testOrders: 1 },
    [...resumed, 303],
    full,
  );
});

test("concurrent catalog continuations assemble one complete snapshot and a failed inventory refresh preserves it", async (t) => {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  runMigrations(db);
  const catalog = new SqliteCatalog(db);
  const transport = createSquarespaceTransport({ pageSize: 2 });
  t.after(() => transport.assertExpected());
  const success = await syncCatalog(transport, catalog);
  transport.assertExpected();
  assert.deepEqual(success, {
    status: "updated",
    mealSkusChanged: true,
    products: 9,
    inventory: 9,
  });
  const trace = transport.requests;
  assert.deepEqual(
    trace
      .slice(0, 3)
      .map((r) => r.operation)
      .sort(),
    ["getInventoryItems", "getProducts", "getStorePages"],
  );
  const snapshot = () => db.prepare("SELECT snapshot FROM squarespace_catalog").get().snapshot;
  const before = snapshot();
  const stored = JSON.parse(before);
  for (const [operation, key] of [
    ["getStorePages", "storePages"],
    ["getProducts", "products"],
    ["getInventoryItems", "inventory"],
  ]) {
    const source = readPage(operation, "sample.json")[key];
    assert.ok(isDeepStrictEqual(stored[key], source), operation);
    const calls = trace.filter((r) => r.operation === operation);
    assert.ok(calls.length > 1 && calls.length === Math.ceil(source.length / 2));
    assert.ok(
      calls.every((r, i) => r.page === i + 1 && r.kind === (i === 0 ? "full" : "continuation")),
    );
  }
  assert.ok(isDeepStrictEqual(catalog.mealSkus(), ["PHYSICAL-1", "PHYSICAL-2"]));
  transport.failOnce("getInventoryItems", 2);
  const failure = await syncCatalog(transport, catalog);
  transport.assertExpected();
  assert.deepEqual(failure, {
    status: "cached",
    failure: "Squarespace inventory HTTP 503 on page 2",
  });
  assert.ok(snapshot() === before, "snapshot changed after a failed refresh");
  assert.deepEqual(
    transport.requests
      .slice(trace.length)
      .filter((r) => r.operation === "getInventoryItems")
      .map((r) => r.outcome),
    ["OK", "PLANNED_FAILURE"],
  );
});

test("an adapter cannot hide a rejected provider request", async (t) => {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  runMigrations(db);
  const store = new SqliteOrderIntake(db);
  const transport = createSquarespaceTransport();
  const report = await fetchOrders(
    store,
    { apiKey: "wrong", request: transport.request },
    "incremental",
  );
  assert.equal(report.failure, "Squarespace request failed on page 1");
  assert.throws(() => transport.assertExpected(), { code: "INVALID_CREDENTIAL" });
  assert.equal(store.lastSync(), null);
});
