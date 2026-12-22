import { openDatabase } from "../../../../apps/backend/src/sqlite/open-database.js";
import { SqliteCatalog } from "../../../../apps/backend/src/sqlite/catalog.js";
import { syncCatalog } from "../../../../apps/backend/src/orders/catalog.js";
import { readPage } from "../../fixtures/squarespace/pages.mjs";

import { expect, it, onTestFinished } from "vitest";
import {
  FREE_TASTINGS_CONTRACT,
  HEALTHY_MEALS_CONTRACT,
  PLANNING_WEEK_CONTRACT,
  SYNC_CATALOG_CONTRACT,
  buildRecipeSeed,
  buildOrderSeed,
  type RecipeSeedSourceRow,
} from "@lodya/core";
import { startLodyaRuntime } from "../../../../apps/backend/src/local-runtime.js";
import { SqliteRecipeSeedStore } from "../../../../apps/backend/src/sqlite/recipe-seed-store.js";
import { kitchen, provider } from "./kitchen.mjs";
it("uses the stored catalog after restart, ignoring workbook filters and retaining tasting overrides", async () => {
  const values = await kitchen();
  {
    using database = await openDatabase(values.databasePath);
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
          lineItemSku: "PHYSICAL-1",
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
          lineItemSku: "TASTE-FREE",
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
  }

  const request = SYNC_CATALOG_CONTRACT.encodeRequest({});
  const first = await startLodyaRuntime({
    databasePath: values.databasePath,
    webRoot: values.webRoot,
    port: 0,
    today: () => "2026-02-04",
    tasting: { freeTastingSku: "TASTE-FREE", oneDayTastingSku: "TASTE-DAY" },
    squarespace: provider(),
  });
  try {
    expect((await fetch(`${first.origin}/api/settings`)).status).toBe(404);
    expect((await fetch(`${first.origin}/api/settings/update`, { method: "PUT" })).status).toBe(
      404,
    );
    expect(await (await fetch(first.origin + HEALTHY_MEALS_CONTRACT.path)).json()).toEqual({
      state: "catalog-required",
    });

    const response = await fetch(`${first.origin}${request.path}`, {
      method: request.method,
      headers: request.headers,
      body: request.body,
    });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      status: "updated",
      mealSkusChanged: true,
      products: 9,
      inventory: 9,
    });
  } finally {
    await first.close();
  }

  const second = await startLodyaRuntime({
    databasePath: values.databasePath,
    webRoot: values.webRoot,
    port: 0,
    today: () => "2026-02-04",
    tasting: { freeTastingSku: "TASTE-FREE", oneDayTastingSku: "TASTE-DAY" },
  });
  onTestFinished(() => second.close());
  const persisted = await fetch(`${second.origin}${PLANNING_WEEK_CONTRACT.path}`);
  expect(await persisted.json()).toBe("2026-02-02");
  const offline = await fetch(second.origin + request.path, {
    method: request.method,
    headers: request.headers,
    body: request.body,
  });
  expect(await offline.json()).toMatchObject({ status: "cached" });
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

const {
  inventory: [stock],
} = readPage("getInventoryItems", "sample.json");
const {
  products: [product],
} = readPage("getProducts", "sample.json");
const {
  storePages: [page],
} = readPage("getStorePages", "sample.json");

it.each([
  ["inventory", { pagination: undefined }, "pagination"],
  ["inventory", { pagination: {} }, "pagination.hasNextPage"],
  ["inventory", { inventory: [stock, stock] }, "inventory.variantId"],
  [
    "inventory",
    { inventory: [{ ...stock, sku: "other" }] },
    "Inventory and product variants disagree",
  ],
  ["inventory", { inventory: [{ ...stock, quantity: "zero" }] }, "inventory.stock"],
  ["products", { products: [product, product] }, "product.id"],
  [
    "products",
    { products: [{ ...product, variants: [...product.variants, ...product.variants] }] },
    "variant.id",
  ],
  ["products", { products: [{ ...product, storePageId: "other" }] }, "Unknown product store page"],
  ["products", { products: [{ ...product, isVisible: 1 }] }, "product.isVisible"],
  ["store_pages", { storePages: [{ ...page, isEnabled: 0 }] }, "storePage.isEnabled"],
  [
    "store_pages",
    { storePages: [{ ...page, urlSlug: "renamed" }] },
    "Could not identify the Meal Order store page",
  ],
] as const)("refuses malformed %s %# before publishing", async (endpoint, changes, failure) => {
  const { databasePath } = await kitchen();
  using db = await openDatabase(databasePath);
  const store = new SqliteCatalog(db);
  const source = provider();
  const request: typeof fetch = async (input, init) => {
    const response = await source.request(input, init);
    if (!String(input).endsWith(`/${endpoint}`)) return response;
    const data = await response.json();
    for (const [key, value] of Object.entries(changes)) {
      if (Array.isArray(value)) data[key].splice(0, 1, ...value);
      else data[key] = value;
    }
    return Response.json(data);
  };
  const report = await syncCatalog(
    { apiKey: source.apiKey, request },
    {
      hasSnapshot: () => store.hasSnapshot(),
      replace: async (data, skus) => store.replace(data, skus),
    },
  );
  expect(report).toEqual({ status: "unavailable", failure });
  expect(store.hasSnapshot()).toBe(false);
});

it("keeps the published snapshot on a forbidden continuation and accepts a later refresh", async () => {
  using db = await openDatabase((await kitchen()).databasePath);
  const catalog = new SqliteCatalog(db);
  const store = {
    hasSnapshot: () => catalog.hasSnapshot(),
    replace: async (data: string, skus: readonly string[]) => catalog.replace(data, skus),
  };
  const source = provider({ pageSize: 3 });
  const saved = () => db.prepare("SELECT snapshot FROM squarespace_catalog").all();
  expect(await syncCatalog(source, store)).toMatchObject({ status: "updated" });
  const before = saved();
  expect(before).toHaveLength(1);
  const request: typeof fetch = async (input, init) => {
    const response = await source.request(input, init);
    const url = new URL(String(input));
    if (url.pathname.endsWith("/inventory") && url.search)
      return new Response("private", { status: 403 });
    return response;
  };
  expect(await syncCatalog({ apiKey: source.apiKey, request }, store)).toEqual({
    status: "cached",
    failure: "Squarespace inventory HTTP 403 on page 2",
  });
  expect(saved()).toEqual(before);
  expect(await syncCatalog(source, store)).toMatchObject({
    status: "updated",
    mealSkusChanged: false,
  });
  expect(saved()).toEqual(before);
});

it("persists stock changes without refreshing menus until the eligible SKU set changes", async () => {
  using db = await openDatabase((await kitchen()).databasePath);
  const catalog = new SqliteCatalog(db);
  const source = provider();
  expect(await syncCatalog(source, catalog)).toMatchObject({ mealSkusChanged: true });
  const saved = () =>
    String(db.prepare("SELECT snapshot FROM squarespace_catalog").get()?.snapshot);
  const before = saved();
  const request: typeof fetch = async (input, init) => {
    const response = await source.request(input, init);
    const data = await response.json();
    if (data.inventory) for (const item of data.inventory) item.quantity += 1;
    if (data.products && addSku) {
      const product = data.products.find((p: { variants: { sku: string }[] }) =>
        p.variants.some((v) => v.sku === "PHYSICAL-1"),
      );
      if (product)
        product.variants.push({ ...product.variants[0], id: "new-test-variant", sku: "EXTRA" });
    }
    return Response.json(data);
  };
  let addSku = false;
  expect(await syncCatalog({ ...source, request }, catalog)).toMatchObject({
    mealSkusChanged: false,
  });
  expect(saved() !== before).toBe(true);
  addSku = true;
  expect(await syncCatalog({ ...source, request }, catalog)).toMatchObject({
    mealSkusChanged: true,
  });
  expect(catalog.mealSkus()).toContain("EXTRA");
});
