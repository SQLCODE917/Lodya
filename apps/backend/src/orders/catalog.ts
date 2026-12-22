import { healthyMealSkus, type CatalogSyncReport } from "@lodya/core";
import { array, object, OrderInputError, parseJson, text } from "./input.js";
import { squarespacePages, type SquarespaceOptions } from "./squarespace-pages.js";

type Catalog = { storePages: unknown[]; products: unknown[]; inventory: unknown[] };

async function collect(options: SquarespaceOptions, path: string, field: keyof Catalog) {
  const items: unknown[] = [];
  await squarespacePages(
    new URL(path, "https://api.squarespace.com"),
    options,
    (body) => {
      const data = object(parseJson(body), field);
      items.push(...array(data[field], field));
      const pagination = object(data.pagination, "pagination");
      if (typeof pagination.hasNextPage !== "boolean")
        throw new OrderInputError("pagination.hasNextPage");
      return pagination;
    },
    `Squarespace ${field}`,
  );
  return items;
}

function unique(ids: Set<string>, value: unknown, field: string) {
  const id = text(value, field);
  if (!id.trim() || ids.has(id)) throw new OrderInputError(field);
  ids.add(id);
  return id;
}

// Validate the join keys and stock before replacing a usable snapshot.
// Keep the complete provider records, including fields Lodya does not display.
export function catalogMealSkus(snapshot: unknown) {
  const catalog = object(snapshot, "catalog");
  const pages = new Set<string>(),
    products = new Set<string>(),
    variants = new Map<string, string>(),
    stock = new Set<string>();
  const storePages = array(catalog.storePages, "storePages").map((value) => {
    const page = object(value, "storePage");
    if (typeof page.isEnabled !== "boolean") throw new OrderInputError("storePage.isEnabled");
    return {
      id: unique(pages, page.id, "storePage.id"),
      urlSlug: text(page.urlSlug, "storePage.urlSlug"),
    };
  });
  const entries = array(catalog.products, "products").map((value) => {
    const product = object(value, "product");
    unique(products, product.id, "product.id");
    text(product.name, "product.name");
    if (typeof product.isVisible !== "boolean") throw new OrderInputError("product.isVisible");
    const storePageId = text(product.storePageId, "product.storePageId");
    if (!pages.has(storePageId)) throw new OrderInputError("Unknown product store page");
    const items = array(product.variants, "product.variants").map((value) => {
      const variant = object(value, "variant");
      const id = text(variant.id, "variant.id"),
        sku = text(variant.sku, "variant.sku");
      if (!id.trim() || variants.has(id)) throw new OrderInputError("variant.id");
      variants.set(id, sku);
      return { sku };
    });
    return { storePageId, variants: items };
  });
  for (const item of array(catalog.inventory, "inventory")) {
    const row = object(item, "inventory");
    const id = unique(stock, row.variantId, "inventory.variantId");
    if (!variants.has(id) || variants.get(id) !== row.sku)
      throw new OrderInputError("Inventory and product variants disagree");
    if (!Number.isSafeInteger(row.quantity) || typeof row.isUnlimited !== "boolean")
      throw new OrderInputError("inventory.stock");
  }
  const skus = healthyMealSkus(storePages, entries);
  if (skus === null) throw new OrderInputError("Could not identify the Meal Order store page");
  return skus;
}

export async function syncCatalog(
  options: SquarespaceOptions,
  store: {
    replace(snapshot: string, skus: readonly string[]): Promise<boolean> | boolean;
    hasSnapshot(): boolean;
  },
): Promise<CatalogSyncReport> {
  try {
    const results = await Promise.allSettled([
      collect(options, "/1.0/commerce/store_pages", "storePages"),
      collect(options, "/v2/commerce/products", "products"),
      collect(options, "/1.0/commerce/inventory", "inventory"),
    ]);
    const [storePages, products, inventory] = results.map((result) => {
      if (result.status === "rejected") throw result.reason;
      return result.value;
    });
    if (!storePages || !products || !inventory) throw new OrderInputError("Incomplete catalog");
    const catalog: Catalog = { storePages, products, inventory };
    const skus = catalogMealSkus(catalog);
    const mealSkusChanged = await store.replace(JSON.stringify(catalog), skus);
    return {
      status: "updated",
      mealSkusChanged,
      products: products.length,
      inventory: inventory.length,
    };
  } catch (error) {
    if (!(error instanceof OrderInputError)) throw error;
    return { status: store.hasSnapshot() ? "cached" : "unavailable", failure: error.message };
  }
}
