import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";

import {
  CUSTOMER_MENUS_CONTRACT,
  EMPTY_RUNTIME_STATUS,
  FREE_TASTINGS_CONTRACT,
  HEALTHY_MEALS_CONTRACT,
  LIST_CUSTOMERS_CONTRACT,
  LIST_MENU_POSITIONS_CONTRACT,
  LIST_RECIPES_CONTRACT,
  LOAD_SETTINGS_CONTRACT,
  ORDER_LEDGER_CONTRACT,
  PRODUCTION_LIST_CONTRACT,
  UPDATE_RECIPE_CONTRACT,
  UPDATE_CUSTOMER_CONTRACT,
  UPDATE_MENU_POSITION_CONTRACT,
  UPDATE_SETTINGS_CONTRACT,
  buildRecipeSeed,
  buildCustomerSeed,
  buildOrderSeed,
  type CustomerDays,
  type RecipeSeedSourceRow,
  type WireResponse,
} from "@lodya/core";
import { afterEach, describe, expect, it } from "vitest";

import {
  type LodyaRuntime,
  type LodyaStartupError,
  type LodyaWebRootError,
  startLodyaRuntime,
} from "./local-runtime.js";
import { runMigrations } from "./sqlite/migrations.js";
import { SqliteRecipeSeedStore } from "./sqlite/recipe-seed-store.js";

const runtimes: LodyaRuntime[] = [];
const directories: string[] = [];

afterEach(async () => {
  await Promise.all(runtimes.splice(0).map((runtime) => runtime.close()));
  await Promise.all(
    directories.splice(0).map((directory) => rm(directory, { recursive: true, force: true })),
  );
});

async function fixture() {
  const directory = await mkdtemp(join(tmpdir(), "lodya-baseline-runtime-"));
  directories.push(directory);
  const webRoot = join(directory, "browser");
  await mkdir(join(webRoot, "assets"), { recursive: true });
  await writeFile(
    join(webRoot, "index.html"),
    '<!doctype html><html><body><main><h1>Lodya</h1></main><script src="/assets/app.js"></script></body></html>',
  );
  await writeFile(join(webRoot, "assets/app.js"), 'document.title = "Lodya";');
  await writeFile(join(webRoot, "assets/app.css"), "body { color: black; }");
  return { directory, webRoot, databasePath: join(directory, "lodya.sqlite") };
}

async function start(
  overrides: Partial<Parameters<typeof startLodyaRuntime>[0]> = {},
): Promise<{ runtime: LodyaRuntime; databasePath: string; webRoot: string }> {
  const values = await fixture();
  const runtime = await startLodyaRuntime({
    databasePath: values.databasePath,
    webRoot: values.webRoot,
    port: 0,
    ...overrides,
  });
  runtimes.push(runtime);
  return { runtime, databasePath: values.databasePath, webRoot: values.webRoot };
}

describe("Local Runtime", () => {
  it("serves browser navigation, assets, HEAD requests, and status on one origin", async () => {
    const { runtime } = await start();
    for (const path of ["/", "/workbook", "/unknown"]) {
      const response = await fetch(`${runtime.origin}${path}`);
      expect(response.status).toBe(200);
      expect(response.headers.get("content-type")).toBe("text/html; charset=utf-8");
      expect(await response.text()).toContain("<main>");
    }

    const script = await fetch(`${runtime.origin}/assets/app.js`);
    expect(script.status).toBe(200);
    expect(script.headers.get("cache-control")).toContain("immutable");

    const style = await fetch(`${runtime.origin}/assets/app.css`, { method: "HEAD" });
    expect(style.status).toBe(200);
    expect(style.headers.get("content-type")).toBe("text/css; charset=utf-8");
    expect(await style.text()).toBe("");

    const status = await fetch(`${runtime.origin}/api/status`);
    expect(status.status).toBe(200);
    expect(await status.json()).toEqual(EMPTY_RUNTIME_STATUS);

    const orders = await fetch(`${runtime.origin}${ORDER_LEDGER_CONTRACT.path}`);
    expect(orders.status).toBe(200);
    expect(await orders.json()).toEqual([]);

    for (const contract of [
      LIST_RECIPES_CONTRACT,
      LOAD_SETTINGS_CONTRACT,
      LIST_CUSTOMERS_CONTRACT,
      LIST_MENU_POSITIONS_CONTRACT,
      CUSTOMER_MENUS_CONTRACT,
      PRODUCTION_LIST_CONTRACT,
      HEALTHY_MEALS_CONTRACT,
      FREE_TASTINGS_CONTRACT,
    ]) {
      const response = await fetch(`${runtime.origin}${contract.path}`);
      expect(response.status, contract.path).toBe(200);
    }
    expect(await (await fetch(`${runtime.origin}${LOAD_SETTINGS_CONTRACT.path}`)).json()).toEqual({
      state: "available",
      settings: {
        freeTastingSkus: ["SQ6072850"],
        oneDayTastingSkus: ["SQ5664035"],
        healthyMealSkus: [],
        planningDateFrom: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
        planningDateTo: expect.any(String),
      },
    });
    expect(await (await fetch(`${runtime.origin}${HEALTHY_MEALS_CONTRACT.path}`)).json()).toEqual(
      [],
    );
    expect(await (await fetch(`${runtime.origin}${FREE_TASTINGS_CONTRACT.path}`)).json()).toEqual(
      [],
    );
  });

  it("keeps API failures separate from browser fallback", async () => {
    const { runtime } = await start();
    const absent = await fetch(`${runtime.origin}/api/absent`);
    expect(absent.status).toBe(404);
    expect(await absent.json()).toEqual({
      error: { code: "ROUTE_NOT_FOUND", message: "The requested local route was not found." },
    });

    const unsupported = await fetch(`${runtime.origin}/api/status`, { method: "POST" });
    expect(unsupported.status).toBe(405);
    expect(unsupported.headers.get("allow")).toBe("GET, HEAD");
  });

  it("logs request context and preserves unexpected API failures", async () => {
    const values = await fixture();
    const database = new DatabaseSync(values.databasePath);
    runMigrations(database);
    database.prepare("INSERT INTO setting_skus VALUES ('healthy_meal',0,'  ')").run();
    database.close();
    const debug: Record<string, unknown>[] = [];
    const errors: Readonly<{ fields: Record<string, unknown>; error: unknown }>[] = [];
    const runtime = await startLodyaRuntime({
      databasePath: values.databasePath,
      webRoot: values.webRoot,
      port: 0,
      logger: {
        debug: (fields) => debug.push(fields),
        error: (fields, error) => errors.push({ fields, error }),
      },
    });
    runtimes.push(runtime);

    const response = await fetch(`${runtime.origin}${LOAD_SETTINGS_CONTRACT.path}`);
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({
      error: {
        code: "INTERNAL_ERROR",
        message: "The local service encountered an unexpected error.",
      },
    });
    await new Promise((resolve) => setImmediate(resolve));
    expect(debug).toContainEqual(
      expect.objectContaining({
        event: "http_request",
        method: "GET",
        path: LOAD_SETTINGS_CONTRACT.path,
        status: 500,
      }),
    );
    expect(errors).toHaveLength(1);
    expect(errors[0]?.fields).toMatchObject({
      event: "api_request_failed",
      method: "GET",
      path: LOAD_SETTINGS_CONTRACT.path,
    });
    expect(errors[0]?.error).toBeInstanceOf(Error);
  });

  it("reports unavailable canonical tables through the Core failure contract", async () => {
    const values = await fixture();
    const database = new DatabaseSync(values.databasePath);
    runMigrations(database);
    database.exec("DROP TABLE orders");
    database.close();
    const runtime = await startLodyaRuntime({
      databasePath: values.databasePath,
      webRoot: values.webRoot,
      port: 0,
    });
    runtimes.push(runtime);

    const response = await fetch(`${runtime.origin}/api/status`);
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({
      error: { code: "STORE_UNAVAILABLE", message: "The local data store is unavailable." },
    });
  });

  it("provides default filters even with orders and no workbook", async () => {
    const values = await fixture();
    const database = new DatabaseSync(values.databasePath);
    runMigrations(database);
    database
      .prepare(
        `INSERT INTO orders (
          order_number, first_source_row, customer_email, first_name, last_name,
          billing_address, shipping_address, phone, created_on
        ) VALUES ('100', 2, 'customer@example.test', 'First', 'Customer',
          'Billing', NULL, '555-0100', '2026-01-01T00:00:00.000Z')`,
      )
      .run();
    database.close();
    const runtime = await startLodyaRuntime({
      databasePath: values.databasePath,
      webRoot: values.webRoot,
      port: 0,
    });
    runtimes.push(runtime);

    for (const contract of [HEALTHY_MEALS_CONTRACT, FREE_TASTINGS_CONTRACT]) {
      const response = await fetch(`${runtime.origin}${contract.path}`);
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual([]);
    }
  });

  it("lists, updates, and preserves a seeded Recipe across restart", async () => {
    const values = await fixture();
    const database = new DatabaseSync(values.databasePath);
    database.exec("PRAGMA foreign_keys = ON");
    runMigrations(database);
    const source: RecipeSeedSourceRow = {
      sourceRow: 2,
      chineseDishName: "粥",
      rawIngredient: "米",
      rawAmount: "1 cup",
      cookedIngredient: null,
      cookedAmount: null,
      chineseNote: null,
      englishDishName: "Congee",
      englishRawIngredient: "Rice",
      englishAmount: "1 cup",
      englishNote: null,
    };
    new SqliteRecipeSeedStore(database).initialize(buildRecipeSeed([source]).seed);
    database.close();

    const first = await startLodyaRuntime({
      databasePath: values.databasePath,
      webRoot: values.webRoot,
      port: 0,
    });
    runtimes.push(first);
    const listResponse = await fetch(`${first.origin}${LIST_RECIPES_CONTRACT.path}`);
    const listParsed = LIST_RECIPES_CONTRACT.parseResponse({
      status: listResponse.status,
      headers: { "content-type": listResponse.headers.get("content-type") ?? "" },
      body: await listResponse.text(),
    });
    expect(listParsed.ok).toBe(true);
    if (!listParsed.ok) return;
    const listedRecipe = listParsed.value.recipes[0];
    if (listedRecipe === undefined) throw new Error("Expected one seeded Recipe.");
    const candidate = { ...listedRecipe, englishName: "Rice Congee" };
    const request = UPDATE_RECIPE_CONTRACT.encodeRequest({
      editSessionId: "test",
      sequence: 2,
      record: candidate,
    });
    const updateResponse = await fetch(`${first.origin}${request.path}`, {
      method: request.method,
      headers: request.headers,
      body: request.body,
    });
    const updateWireResponse: WireResponse = {
      status: updateResponse.status,
      headers: { "content-type": updateResponse.headers.get("content-type") ?? "" },
      body: await updateResponse.text(),
    };
    expect(UPDATE_RECIPE_CONTRACT.parseResponse(updateWireResponse)).toMatchObject({
      ok: true,
      value: {
        outcome: "completed",
        result: { outcome: "updated", recipe: { englishName: "Rice Congee" } },
      },
    });
    const older = UPDATE_RECIPE_CONTRACT.encodeRequest({
      editSessionId: "test",
      sequence: 1,
      record: listedRecipe,
    });
    const skipped = await fetch(`${first.origin}${older.path}`, {
      method: older.method,
      headers: older.headers,
      body: older.body,
    });
    expect(await skipped.json()).toEqual({ outcome: "superseded", sequence: 1 });
    await first.close();
    runtimes.splice(runtimes.indexOf(first), 1);

    const second = await startLodyaRuntime({
      databasePath: values.databasePath,
      webRoot: values.webRoot,
      port: 0,
    });
    runtimes.push(second);
    const persistedResponse = await fetch(`${second.origin}${LIST_RECIPES_CONTRACT.path}`);
    expect((await persistedResponse.json()).recipes[0].englishName).toBe("Rice Congee");
  });

  it("rejects malformed and oversized Recipe requests", async () => {
    const { runtime } = await start();
    const malformed = await fetch(`${runtime.origin}${UPDATE_RECIPE_CONTRACT.path}`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: "{}",
    });
    expect(malformed.status).toBe(400);
    expect(await malformed.json()).toEqual({
      error: { code: "INVALID_REQUEST", message: "The request is invalid." },
    });

    const oversized = await fetch(`${runtime.origin}${UPDATE_RECIPE_CONTRACT.path}`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: "x".repeat(1_000_001),
    });
    expect(oversized.status).toBe(413);
  });

  it("updates Editable Settings and preserves them across restart", async () => {
    const values = await fixture();
    const database = new DatabaseSync(values.databasePath);
    database.exec("PRAGMA foreign_keys = ON");
    runMigrations(database);
    const source: RecipeSeedSourceRow = {
      sourceRow: 2,
      chineseDishName: "粥",
      rawIngredient: null,
      rawAmount: null,
      cookedIngredient: null,
      cookedAmount: null,
      chineseNote: null,
      englishDishName: "Congee",
      englishRawIngredient: null,
      englishAmount: null,
      englishNote: null,
    };
    new SqliteRecipeSeedStore(database).initialize({
      ...buildRecipeSeed([source]).seed,
      settings: {
        freeTastingSkus: ["FREE"],
        oneDayTastingSkus: ["ONE"],
        healthyMealSkus: ["HEALTHY"],
        planningDateFrom: "2026-01-01",
        planningDateTo: "2026-01-07",
      },
      orders: buildOrderSeed([
        {
          sourceRow: 2,
          orderNumber: "100",
          customerEmail: "customer@example.test",
          firstName: "Local",
          lastName: "Customer",
          billingAddress: "Billing",
          shippingAddress: "Shipping",
          phone: "555-0100",
          lineItemQuantity: 2,
          lineItemProductName: "Healthy Meal",
          lineItemSku: "HEALTHY-A",
          freeTastingDeliveryDate: null,
          deliveryDayNextWeek: null,
          healthyMealsDeliveryDate: "2026-02-04",
          createdOn: "2026-02-02T12:00:00.000Z",
          recurringDeliveryAddress: null,
          recurringCustomerName: null,
          healthyMealsNote: "No note",
          freeTastingDueDate: null,
        },
        {
          sourceRow: 3,
          orderNumber: "100",
          customerEmail: "customer@example.test",
          firstName: "Local",
          lastName: "Customer",
          billingAddress: "Billing",
          shippingAddress: "Shipping",
          phone: "555-0100",
          lineItemQuantity: 1,
          lineItemProductName: "Free Tasting",
          lineItemSku: "FREE-NEW",
          freeTastingDeliveryDate: "2026-02-03",
          deliveryDayNextWeek: null,
          healthyMealsDeliveryDate: null,
          createdOn: "2026-02-02T12:00:00.000Z",
          recurringDeliveryAddress: "Recurring",
          recurringCustomerName: null,
          healthyMealsNote: null,
          freeTastingDueDate: "Due",
        },
      ]),
      customers: [],
      menuPositions: [],
    });
    database.close();

    const first = await startLodyaRuntime({
      databasePath: values.databasePath,
      webRoot: values.webRoot,
      port: 0,
      today: () => "2026-02-04",
      tasting: { freeTastingSku: "FREE-NEW", oneDayTastingSku: "ONE-NEW" },
    });
    runtimes.push(first);
    const candidate = {
      freeTastingSkus: ["FREE-NEW"],
      oneDayTastingSkus: ["ONE-NEW"],
      healthyMealSkus: ["HEALTHY-A", "HEALTHY-B"],
      planningDateFrom: "2026-02-02",
      planningDateTo: "2026-02-09",
    };
    const request = UPDATE_SETTINGS_CONTRACT.encodeRequest({
      editSessionId: "test",
      sequence: 1,
      record: { healthyMealSkus: candidate.healthyMealSkus },
    });
    const tampered = await fetch(`${first.origin}${request.path}`, {
      method: request.method,
      headers: request.headers,
      body: JSON.stringify({ editSessionId: "old", sequence: 1, record: candidate }),
    });
    expect(tampered.status).toBe(400);
    const response = await fetch(`${first.origin}${request.path}`, {
      method: request.method,
      headers: request.headers,
      body: request.body,
    });
    expect(response.status).toBe(200);
    await first.close();
    runtimes.splice(runtimes.indexOf(first), 1);

    const second = await startLodyaRuntime({
      databasePath: values.databasePath,
      webRoot: values.webRoot,
      port: 0,
      today: () => "2026-02-04",
      tasting: { freeTastingSku: "FREE-NEW", oneDayTastingSku: "ONE-NEW" },
    });
    runtimes.push(second);
    const persisted = await fetch(`${second.origin}${LOAD_SETTINGS_CONTRACT.path}`);
    expect(await persisted.json()).toEqual({ state: "available", settings: candidate });
    for (const contract of [HEALTHY_MEALS_CONTRACT, FREE_TASTINGS_CONTRACT]) {
      for (const [date, status] of [
        ["2026-02-09", 200],
        ["2026-02-03", 400],
        ["2026-01-26", 400],
        ["not-a-date", 400],
      ] as const) {
        const request = contract.encodeRequest(date);
        const result = await fetch(second.origin + request.path, { headers: request.headers });
        expect(result.status).toBe(status);
        if (status === 200) expect(await result.json()).toEqual([]);
      }
    }
    const healthyMeals = await fetch(`${second.origin}${HEALTHY_MEALS_CONTRACT.path}`);
    expect(await healthyMeals.json()).toEqual([
      expect.objectContaining({
        orderNumber: "100",
        lineItemProductName: "Healthy Meal",
        lineItemQuantity: 2,
      }),
    ]);
    const freeTastings = await fetch(`${second.origin}${FREE_TASTINGS_CONTRACT.path}`);
    expect(await freeTastings.json()).toEqual([
      expect.objectContaining({
        orderNumber: "100",
        lineItemProductName: "Free Tasting",
        recurringDeliveryAddress: "Recurring",
      }),
    ]);
  });

  it("updates Customer Meal Plan Days and preserves them across restart", async () => {
    const values = await fixture();
    const database = new DatabaseSync(values.databasePath);
    runMigrations(database);
    const emptyDays: CustomerDays = {
      monday: null,
      tuesday: null,
      wednesday: null,
      thursday: null,
      friday: null,
      saturday: null,
      sunday: null,
      nextMonday: null,
    };
    const customer = buildCustomerSeed([
      { sourceRow: 2, displayName: "Local Customer", days: emptyDays },
    ])[0];
    if (customer === undefined) throw new Error("Expected a Customer fixture.");
    database
      .prepare("INSERT INTO customers VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
      .run(
        customer.customerId,
        customer.displayName,
        customer.firstSourceRow,
        null,
        null,
        null,
        null,
        null,
        null,
        null,
        null,
      );
    database.close();

    const first = await startLodyaRuntime({
      databasePath: values.databasePath,
      webRoot: values.webRoot,
      port: 0,
    });
    runtimes.push(first);
    const candidate = { ...customer, days: { ...emptyDays, monday: 12, friday: 4 } };
    const request = UPDATE_CUSTOMER_CONTRACT.encodeRequest({
      editSessionId: "test",
      sequence: 1,
      record: candidate,
    });
    const response = await fetch(`${first.origin}${request.path}`, {
      method: request.method,
      headers: request.headers,
      body: request.body,
    });
    expect(response.status).toBe(200);
    await first.close();
    runtimes.splice(runtimes.indexOf(first), 1);

    const second = await startLodyaRuntime({
      databasePath: values.databasePath,
      webRoot: values.webRoot,
      port: 0,
    });
    runtimes.push(second);
    const persisted = await fetch(`${second.origin}${LIST_CUSTOMERS_CONTRACT.path}`);
    expect(await persisted.json()).toEqual([candidate]);
  });

  it("updates a Menu Position and preserves resolved assignments across restart", async () => {
    const values = await fixture();
    const database = new DatabaseSync(values.databasePath);
    database.exec("PRAGMA foreign_keys = ON");
    runMigrations(database);
    database
      .prepare(
        "INSERT INTO recipes (source_key, chinese_name, english_name, first_source_row) VALUES ('zh:Known', 'Known', 'Known', 2)",
      )
      .run();
    database
      .prepare(
        "INSERT INTO customers VALUES ('customer:2', 'Customer', 2, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL)",
      )
      .run();
    database
      .prepare("INSERT INTO menu_positions VALUES ('menu-position:2', 'customer:2', 2, 1, 1)")
      .run();
    database
      .prepare("INSERT INTO menu_assignments VALUES ('menu-position:2', 'monday', 'Missing', NULL)")
      .run();
    database.close();

    const first = await startLodyaRuntime({
      databasePath: values.databasePath,
      webRoot: values.webRoot,
      port: 0,
    });
    runtimes.push(first);
    const listed = await fetch(`${first.origin}${LIST_MENU_POSITIONS_CONTRACT.path}`);
    const snapshot = await listed.json();
    const existing = snapshot.menuPositions[0];
    const candidate = {
      ...existing,
      displayGroup: 4,
      assignments: {
        ...existing.assignments,
        monday: null,
        tuesday: { planningDay: "tuesday", dishName: "Known", recipeSourceKey: null },
      },
    };
    const request = UPDATE_MENU_POSITION_CONTRACT.encodeRequest({
      editSessionId: "test",
      sequence: 1,
      record: candidate,
    });
    const response = await fetch(`${first.origin}${request.path}`, {
      method: request.method,
      headers: request.headers,
      body: request.body,
    });
    expect(response.status).toBe(200);
    await first.close();
    runtimes.splice(runtimes.indexOf(first), 1);

    const second = await startLodyaRuntime({
      databasePath: values.databasePath,
      webRoot: values.webRoot,
      port: 0,
    });
    runtimes.push(second);
    const persisted = await fetch(`${second.origin}${LIST_MENU_POSITIONS_CONTRACT.path}`);
    expect((await persisted.json()).menuPositions[0]).toMatchObject({
      displayGroup: 4,
      assignments: { monday: null, tuesday: { dishName: "Known", recipeSourceKey: "zh:Known" } },
    });
    const menus = await fetch(`${second.origin}${CUSTOMER_MENUS_CONTRACT.path}`);
    expect((await menus.json()).menus.tuesday[0]).toMatchObject({
      mealPlanDay: null,
      items: [{ dishName: "Known", position: 1, recipeSourceKey: "zh:Known" }],
    });
    const production = await fetch(`${second.origin}${PRODUCTION_LIST_CONTRACT.path}`);
    expect((await production.json()).lists.tuesday).toEqual([
      expect.objectContaining({
        displayGroup: 4,
        dishName: "Known",
        englishName: "Known",
        quantity: 1,
      }),
    ]);
  });

  it("serves empty HEAD responses and unknown binary content", async () => {
    const { runtime, webRoot } = await start({ databasePath: ":memory:" });
    await writeFile(join(webRoot, "assets", "sample.bin"), "binary");

    const status = await fetch(`${runtime.origin}/api/status`, { method: "HEAD" });
    expect(status.status).toBe(200);
    expect(await status.text()).toBe("");

    const absent = await fetch(`${runtime.origin}/api/absent`, { method: "HEAD" });
    expect(absent.status).toBe(404);
    expect(await absent.text()).toBe("");

    const missing = await fetch(`${runtime.origin}/assets/missing.js`, { method: "HEAD" });
    expect(missing.status).toBe(404);
    expect(await missing.text()).toBe("");

    const binary = await fetch(`${runtime.origin}/assets/sample.bin`);
    expect(binary.headers.get("content-type")).toBe("application/octet-stream");
  });

  it("rejects missing, malformed, unsafe, and unsupported browser requests", async () => {
    const { runtime } = await start();
    expect((await fetch(`${runtime.origin}/assets/missing.js`)).status).toBe(404);
    expect((await fetch(`${runtime.origin}/assets/%2e%2e%2Fpackage.json`)).status).toBe(400);
    expect((await fetch(`${runtime.origin}/%E0%A4%A`)).status).toBe(400);
    const unsupported = await fetch(`${runtime.origin}/workbook`, { method: "POST" });
    expect(unsupported.status).toBe(405);
    expect(unsupported.headers.get("allow")).toBe("GET, HEAD");
    expect((await fetch(`${runtime.origin}/assets/`)).status).toBe(500);
  });

  it("uses loopback by default and accepts an explicit bind address", async () => {
    const first = await start();
    expect(first.runtime.origin).toMatch(/^http:\/\/127\.0\.0\.1:/);
    const second = await start({ host: "127.0.0.2" });
    expect(second.runtime.origin).toMatch(/^http:\/\/127\.0\.0\.2:/);
    expect((await fetch(`${second.runtime.origin}/`)).status).toBe(200);
  });

  it("opens an empty canonical schema and closes resources exactly once", async () => {
    const { runtime, databasePath } = await start();
    const origin = runtime.origin;
    await runtime.close();
    await runtime.close();
    runtimes.splice(runtimes.indexOf(runtime), 1);
    await expect(fetch(`${origin}/api/status`)).rejects.toThrow();

    const database = new DatabaseSync(databasePath);
    expect(
      database
        .prepare(
          "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name",
        )
        .all(),
    ).toEqual([
      { name: "approved_soup_placements" },
      { name: "customers" },
      { name: "editable_settings" },
      { name: "menu_assignments" },
      { name: "menu_positions" },
      { name: "order_lines" },
      { name: "orders" },
      { name: "recipe_components" },
      { name: "recipes" },
      { name: "schema_migrations" },
      { name: "service_schedules" },
      { name: "setting_skus" },
      { name: "squarespace_responses" },
      { name: "squarespace_sync" },
    ]);
    expect(database.prepare("SELECT COUNT(*) AS count FROM recipes").get()).toEqual({ count: 0 });
    expect(database.prepare("SELECT COUNT(*) AS count FROM recipe_components").get()).toEqual({
      count: 0,
    });
    database.close();
  });

  it("returns a typed diagnostic when SQLite cannot open", async () => {
    const values = await fixture();
    await expect(
      startLodyaRuntime({ databasePath: values.directory, webRoot: values.webRoot, port: 0 }),
    ).rejects.toMatchObject({
      name: "LodyaStartupError",
      code: "SQLITE_OPEN_FAILED",
      databasePath: values.directory,
      message: `Unable to open SQLite database at "${values.directory}".`,
    } satisfies Partial<LodyaStartupError>);
  });

  it("closes SQLite when the built Frontend is unavailable", async () => {
    const values = await fixture();
    const missing = join(values.directory, "missing-browser");
    await expect(
      startLodyaRuntime({ databasePath: values.databasePath, webRoot: missing, port: 0 }),
    ).rejects.toMatchObject({
      name: "LodyaWebRootError",
      code: "WEB_ROOT_INVALID",
      webRoot: missing,
    } satisfies Partial<LodyaWebRootError>);
    new DatabaseSync(values.databasePath).close();
  });

  it("closes SQLite when the listener cannot bind", async () => {
    const blocker = createServer();
    await new Promise<void>((resolve) => blocker.listen(0, "127.0.0.1", resolve));
    const address = blocker.address();
    if (address === null || typeof address === "string") throw new Error("missing blocker port");
    const values = await fixture();
    try {
      await expect(
        startLodyaRuntime({
          databasePath: values.databasePath,
          webRoot: values.webRoot,
          host: "127.0.0.1",
          port: address.port,
        }),
      ).rejects.toMatchObject({ code: "EADDRINUSE" });
      new DatabaseSync(values.databasePath).close();
    } finally {
      await new Promise<void>((resolve, reject) =>
        blocker.close((error) => (error === undefined ? resolve() : reject(error))),
      );
    }
  });
});
