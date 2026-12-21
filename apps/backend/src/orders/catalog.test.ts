import { DatabaseSync } from "node:sqlite";
import { expect, it } from "vitest";
import { runMigrations } from "../sqlite/migrations.js";
import { SqliteCatalog } from "../sqlite/catalog.js";
import { syncCatalog } from "./catalog.js";

const page = { id: "p", urlSlug: "meal-order", isEnabled: true };
const product = {
  id: "a",
  name: "Lunch",
  storePageId: "p",
  isVisible: false,
  variants: [{ id: "v", sku: "MEAL", pricing: { price: 21 } }],
};
const stock = { variantId: "v", sku: "MEAL", quantity: 0, isUnlimited: false };
const done = { hasNextPage: false };
function feed(override: Record<string, unknown> = {}): typeof fetch {
  const pages: Record<string, unknown> = {
    store_pages: { storePages: [page], pagination: done },
    products: { products: [product], pagination: done },
    inventory: { inventory: [stock], pagination: done },
    ...override,
  };
  return async (input, init) => {
    const url = new URL(String(input));
    const key = url.pathname.split("/").at(-1) + url.search;
    if (
      url.origin !== "https://api.squarespace.com" ||
      init?.redirect !== "error" ||
      init.headers === undefined ||
      new Headers(init.headers).get("authorization") !== "Bearer example"
    )
      throw Error("unexpected request");
    const data = pages[key];
    return data instanceof Response ? data : Response.json(data);
  };
}

it("stores all catalog pages and stock as one replaceable snapshot, including a stockless gift card", async () => {
  using db = new DatabaseSync(":memory:");
  runMigrations(db);
  const store = new SqliteCatalog(db);
  const sync = (request: typeof fetch) =>
    syncCatalog(
      { apiKey: "example", request },
      {
        replace: async (value) => store.replace(value),
        hasSnapshot: () => store.hasSnapshot(),
      },
    );
  const gift = {
    ...product,
    id: "gift",
    type: "GIFT_CARD",
    storePageId: "t",
    variants: [{ id: "g", sku: "GIFT" }],
  };
  const second = { ...stock, variantId: "v2", sku: "B", quantity: 6 };
  const more = { hasNextPage: true, nextPageCursor: "next" };
  const first = await sync(
    feed({
      store_pages: { storePages: [page], pagination: more },
      "store_pages?cursor=next": {
        storePages: [{ ...page, id: "t", urlSlug: "tastings" }],
        pagination: done,
      },
      products: { products: [product], pagination: more },
      "products?cursor=next": {
        products: [gift, { ...product, id: "b", variants: [{ sku: "B", id: "v2" }] }],
        pagination: done,
      },
      inventory: { inventory: [stock], pagination: more },
      "inventory?cursor=next": { inventory: [second], pagination: done },
    }),
  );
  expect(first).toEqual({ status: "updated", products: 3, inventory: 2 });
  expect(store.mealSkus()).toEqual(["MEAL", "B"]);
  const read = () => db.prepare("SELECT snapshot FROM squarespace_catalog").all();
  const saved = read();
  expect(JSON.parse(String(saved[0]?.snapshot))).toMatchObject({
    inventory: [stock, second],
    products: [product, gift, expect.anything()],
  });
  const failed = await sync(
    feed({
      inventory: { inventory: [stock], pagination: more },
      "inventory?cursor=next": new Response("private", { status: 403 }),
    }),
  );
  expect(failed).toEqual({ status: "cached", failure: "Squarespace inventory HTTP 403 on page 2" });
  expect(read()).toEqual(saved);
  expect(await sync(feed())).toMatchObject({ status: "updated" });
  expect(read()).toHaveLength(1);
  expect(store.mealSkus()).toEqual(["MEAL"]);
});

it.each([
  { inventory: { inventory: [stock] } },
  { inventory: { inventory: [stock], pagination: {} } },
  { inventory: { inventory: [stock, stock], pagination: done } },
  { inventory: { inventory: [{ ...stock, sku: "other" }], pagination: done } },
  { inventory: { inventory: [{ ...stock, quantity: "zero" }], pagination: done } },
  { products: { products: [product, product], pagination: done } },
  {
    products: {
      products: [{ ...product, variants: [...product.variants, ...product.variants] }],
      pagination: done,
    },
  },
  { products: { products: [{ ...product, storePageId: "other" }], pagination: done } },
  { products: { products: [{ ...product, isVisible: 1 }], pagination: done } },
  { store_pages: { storePages: [{ ...page, isEnabled: 0 }], pagination: done } },
  { store_pages: { storePages: [{ ...page, urlSlug: "renamed" }], pagination: done } },
])("refuses malformed or incomplete catalog %# without publishing", async (override) => {
  const result = await syncCatalog(
    { apiKey: "example", request: feed(override) },
    {
      hasSnapshot: () => false,
      replace: async () => {
        throw Error("Unexpected publish");
      },
    },
  );
  expect(result).toMatchObject({ status: "unavailable" });
});
