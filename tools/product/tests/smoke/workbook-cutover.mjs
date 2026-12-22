import assert from "node:assert/strict";
import { access, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";

import { startLodyaRuntime } from "../../../../apps/backend/dist/local-runtime.js";
import { runSeedCommand } from "../../../../apps/backend/dist/seed.js";
import { openDatabase } from "../../../../apps/backend/dist/sqlite/open-database.js";
import { SqliteCustomerDays } from "../../../../apps/backend/dist/sqlite/customer-days.js";
import { SqliteRecipeSeedStore } from "../../../../apps/backend/dist/sqlite/recipe-seed-store.js";
import { readCustomerDaysSheet } from "../../../../apps/backend/dist/workbook/read-customer-days-sheet.js";
import { readInputSheet } from "../../../../apps/backend/dist/workbook/read-input-sheet.js";
import { readOrderSheet } from "../../../../apps/backend/dist/workbook/read-order-sheet.js";
import { readRecipeSheet } from "../../../../apps/backend/dist/workbook/read-recipe-sheet.js";
import { readSettingsSheet } from "../../../../apps/backend/dist/workbook/read-settings-sheet.js";
import {
  FREE_TASTINGS_CONTRACT,
  HEALTHY_MEALS_CONTRACT,
  SYNC_CATALOG_CONTRACT,
  LIST_RECIPES_CONTRACT,
  PLANNING_WEEK_CONTRACT,
  ORDER_LEDGER_CONTRACT,
  RUNTIME_STATUS,
  RUNTIME_STATUS_CONTRACT,
  deriveFreeTastings,
  deriveHealthyMeals,
  workbookOrder,
  listRecipeCatalog,
  seedWorkbook,
} from "../../../../packages/core/dist/index.js";

const workbookPath = resolve(".local/seed/lodya-workbook.xlsx");
await access(workbookPath);

const temporaryDirectory = await mkdtemp(join(tmpdir(), "lodya-workbook-cutover-"));
const databasePath = join(temporaryDirectory, "lodya.sqlite");
let runtime;

const seedDependencies = (output, errors) => ({
  readRecipeSheet,
  readOrderSheet,
  readCustomerDaysSheet,
  readInputSheet,
  readSettingsSheet,
  openStore: async (path) => {
    const database = await openDatabase(path);
    return {
      store: new SqliteRecipeSeedStore(database),
      close: () => database.close(),
    };
  },
  writeOutput: (message) => output.push(message),
  writeError: (message) => errors.push(message),
});

async function request(contract, value) {
  const encoded = contract.encodeRequest(value);
  const response = await fetch(`${runtime.origin}${encoded.path}`, {
    method: encoded.method,
    headers: encoded.headers,
    body: encoded.body || undefined,
  });
  const headers = Object.fromEntries(response.headers.entries());
  const parsed = contract.parseResponse({
    status: response.status,
    headers,
    body: await response.text(),
  });
  assert.equal(parsed.ok, true, parsed.ok ? undefined : parsed.diagnostic.message);
  return parsed.value;
}

try {
  const [recipeRows, settings, orderRows, customerRows, menuRows] = await Promise.all([
    readRecipeSheet(workbookPath),
    readSettingsSheet(workbookPath),
    readOrderSheet(workbookPath),
    readCustomerDaysSheet(workbookPath),
    readInputSheet(workbookPath),
  ]);
  let expectedSeed;
  await seedWorkbook(recipeRows, settings, orderRows, customerRows, menuRows, {
    initialize: (seed) => {
      expectedSeed = seed;
    },
  });
  assert.ok(expectedSeed);

  const firstOutput = [];
  const firstErrors = [];
  const firstExitCode = await runSeedCommand(
    ["--workbook", workbookPath, "--database", databasePath],
    seedDependencies(firstOutput, firstErrors),
  );
  assert.equal(firstExitCode, 0, firstErrors.join("\n"));
  assert.match(firstOutput.join("\n"), /Workbook Recipe Seed: imported/);

  const secondOutput = [];
  const secondErrors = [];
  const secondExitCode = await runSeedCommand(
    ["--workbook", workbookPath, "--database", databasePath],
    seedDependencies(secondOutput, secondErrors),
  );
  assert.equal(secondExitCode, 1);
  assert.equal(secondOutput.length, 0);
  assert.match(secondErrors.join("\n"), /RECIPE_SEED_ALREADY_INITIALIZED/);

  const database = new DatabaseSync(databasePath, { readOnly: true });
  try {
    const count = (table) => database.prepare(`SELECT COUNT(*) AS count FROM ${table}`).get().count;
    assert.equal(count("recipes"), expectedSeed.recipes.length);
    assert.equal(
      count("recipe_components"),
      expectedSeed.recipes.reduce((total, recipe) => total + recipe.components.length, 0),
    );
    assert.equal(count("editable_settings"), 1);
    assert.equal(
      count("setting_skus"),
      settings.freeTastingSkus.length +
        settings.oneDayTastingSkus.length +
        settings.healthyMealSkus.length,
    );
    assert.equal(count("orders"), expectedSeed.orders.length);
    assert.equal(
      count("order_lines"),
      expectedSeed.orders.reduce((total, order) => total + order.lines.length, 0),
    );
    assert.deepEqual(new SqliteCustomerDays(database).list(), expectedSeed.customers);
    assert.equal(count("menu_positions"), expectedSeed.menuPositions.length);
    assert.equal(
      count("menu_assignments"),
      expectedSeed.menuPositions.reduce(
        (total, position) =>
          total + Object.values(position.assignments).filter((value) => value !== null).length,
        0,
      ),
    );
    assert.deepEqual(database.prepare("PRAGMA foreign_key_check").all(), []);
  } finally {
    database.close();
  }

  const recipePort = {
    list: () => expectedSeed.recipes,
    find: () => null,
    replace: () => undefined,
  };
  const activeSettings = {
    ...expectedSeed.settings,
    freeTastingSkus: ["SQ6072850"],
    oneDayTastingSkus: ["SQ5664035"],
    planningDateFrom: "2026-12-21",
    planningDateTo: "2026-12-28",
  };
  const settingsPort = { load: () => activeSettings, replace: () => undefined };
  const expectedOrders = expectedSeed.orders.map(workbookOrder);
  const orderPort = {
    hasOrders: () => expectedOrders.length > 0,
    candidates: () => expectedOrders,
  };
  runtime = await startLodyaRuntime({
    databasePath,
    today: () => "2026-12-24",
    squarespace: {
      apiKey: "synthetic",
      request: async (input) => {
        const key = String(input).split("/").at(-1);
        const data =
          key === "store_pages"
            ? { storePages: [{ id: "p", urlSlug: "meal-order", isEnabled: true }] }
            : key === "products"
              ? {
                  products: [
                    {
                      id: "a",
                      name: "Meal",
                      isVisible: true,
                      storePageId: "p",
                      variants: activeSettings.healthyMealSkus.map((sku, i) => ({
                        id: String(i),
                        sku,
                      })),
                    },
                  ],
                }
              : { inventory: [] };
        return Response.json({ ...data, pagination: { hasNextPage: false } });
      },
    },
    host: "127.0.0.1",
    port: 0,
  });
  assert.equal((await request(SYNC_CATALOG_CONTRACT, {})).status, "updated");
  assert.deepEqual(await request(RUNTIME_STATUS_CONTRACT), RUNTIME_STATUS);
  assert.deepEqual(await request(LIST_RECIPES_CONTRACT), await listRecipeCatalog(recipePort));
  assert.equal(await request(PLANNING_WEEK_CONTRACT), activeSettings.planningDateFrom);
  const actualOrders = [];
  for (let page = 0; actualOrders.length < expectedOrders.length; page++) {
    const batch = await request(ORDER_LEDGER_CONTRACT, { page, search: "", selected: null });
    assert.equal(batch.page, page);
    assert.equal(batch.total, expectedOrders.length);
    actualOrders.push(...batch.orders);
  }
  assert.deepEqual(actualOrders, expectedOrders);
  assert.deepEqual(
    await request(HEALTHY_MEALS_CONTRACT),
    await deriveHealthyMeals(orderPort, settingsPort),
  );
  assert.deepEqual(
    await request(FREE_TASTINGS_CONTRACT),
    await deriveFreeTastings(orderPort, settingsPort),
  );

  const frontend = await (await fetch(`${runtime.origin}/`)).text();
  for (const sectionId of [
    "recipe-catalog-view",

    "order-ledger-view",
    "week",
    "customer-menus",
    "production-list",
    "healthy-meals-view",
    "free-tastings-view",
  ]) {
    assert.match(frontend, new RegExp(`id="${sectionId}"`));
  }

  process.stdout.write("Private Workbook cutover verification passed.\n");
} finally {
  await runtime?.close();
  await rm(temporaryDirectory, { recursive: true, force: true });
}
