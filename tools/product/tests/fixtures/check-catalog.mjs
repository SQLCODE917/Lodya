import { historicalLines, scenarios } from "./order-scenarios.mjs";

function failure(operation, pointer, code = "SCENARIO_MISMATCH", fixture = "sample.json") {
  return { operation, fixture, code, pointer };
}

function checkProducts(pages, products, variants) {
  const productIds = new Set();
  for (const [i, product] of products.entries()) {
    const path = `/products/${i}`;
    if (!product.id.trim()) return failure("getProducts", `${path}/id`);
    if (productIds.has(product.id)) return failure("getProducts", `${path}/id`, "DUPLICATE_ID");
    productIds.add(product.id);
    if (!pages.has(product.storePageId))
      return failure("getProducts", `${path}/storePageId`, "UNKNOWN_REFERENCE");
    for (const [j, variant] of product.variants.entries()) {
      const at = `${path}/variants/${j}`;
      if (!variant.id.trim()) return failure("getProducts", `${at}/id`);
      if (variants.has(variant.id)) return failure("getProducts", `${at}/id`, "DUPLICATE_ID");
      if (!variant.sku.trim()) return failure("getProducts", `${at}/sku`);
      variants.set(variant.id, { product, variant, at });
    }
  }
  return null;
}

function checkStock(inventory, variants) {
  const seen = new Set();
  for (const [i, row] of inventory.entries()) {
    const path = `/inventory/${i}`;
    const source = variants.get(row.variantId);
    if (!source) return failure("getInventoryItems", `${path}/variantId`, "UNKNOWN_REFERENCE");
    if (seen.has(row.variantId))
      return failure("getInventoryItems", `${path}/variantId`, "DUPLICATE_ID");
    seen.add(row.variantId);
    if (row.sku !== source.variant.sku)
      return failure("getInventoryItems", `${path}/sku`, "REFERENCE_MISMATCH");
    if (source.product.type === "GIFT_CARD")
      return failure("getInventoryItems", `${path}/variantId`);
    const { stock } = source.variant;
    if (row.quantity !== stock.quantity)
      return failure("getInventoryItems", `${path}/quantity`, "STOCK_MISMATCH");
    if (row.isUnlimited !== stock.unlimited)
      return failure("getInventoryItems", `${path}/isUnlimited`, "STOCK_MISMATCH");
  }
  for (const [id, { product, at }] of variants) {
    if (product.type !== "GIFT_CARD" && !seen.has(id))
      return failure("getProducts", `${at}/id`, "MISSING_INVENTORY");
  }
  return null;
}

const fixedFiles = new Set(["two-services.json", ...scenarios.map((scenario) => scenario.file)]);
const history = Object.values(historicalLines);

function checkLine(line, historical, variants, mismatch) {
  const current = variants.get(line.variantId);
  if (!historical) {
    if (!current) return mismatch("variantId", "UNKNOWN_REFERENCE");
    const { product, variant } = current;
    if (line.productId !== product.id) return mismatch("productId");
    if (line.sku !== variant.sku) return mismatch("sku");
    const type = product.type === "PHYSICAL" ? "PHYSICAL_PRODUCT" : product.type;
    if (line.lineItemType !== type) return mismatch("lineItemType");
    return null;
  }

  for (const key of ["variantId", "productId", "sku", "lineItemType"]) {
    if (line[key] !== historical.line[key]) return mismatch(key);
  }
  if (current) return failure("getProducts", `${current.at}/id`);
  // Only inspect SKU reuse after proving the original purchase and the retired variant.
  const matches = [...variants.values()].filter(({ variant }) => variant.sku === line.sku);
  if (historical === historicalLines.discontinued) {
    return matches.length ? failure("getProducts", `${matches[0].at}/sku`) : null;
  }
  return matches.some(({ product }) => product.id !== line.productId)
    ? null
    : mismatch("sku", "SCENARIO_MISMATCH");
}

function checkPurchases(orders, variants) {
  const remaining = new Set(history);
  for (const [file, { result }] of Object.entries(orders)) {
    const fixture = fixedFiles.has(file) ? file : "orders";
    for (const [i, order] of result.entries()) {
      for (const [j, line] of order.lineItems.entries()) {
        const path = `/result/${i}/lineItems/${j}`;
        const historical = history.find((h) => h.orderId === order.id && h.line.id === line.id);
        const error = checkLine(line, historical, variants, (field, code = "REFERENCE_MISMATCH") =>
          failure("getOrders", `${path}/${field}`, code, fixture),
        );
        if (error) return error;
        if (historical) remaining.delete(historical);
      }
    }
  }
  if (remaining.size) return failure("getOrders", "/result", "SCENARIO_MISMATCH", "history.json");
  return null;
}

// Check the distinguishing examples only after checking every reference.
function checkCoverage(pages, products, inventory) {
  const slugs = new Set(["meal-order", "tastings", "other-purchases"]);
  for (const [i, page] of [...pages.values()].entries()) {
    if (!page.isEnabled) return failure("getStorePages", `/storePages/${i}/isEnabled`);
    if (!slugs.delete(page.urlSlug)) return failure("getStorePages", `/storePages/${i}/urlSlug`);
  }
  if (slugs.size) return failure("getStorePages", "/storePages");
  const placement = new Map([
    ["p-physical", "meal-order"],
    ["p-day", "tastings"],
    ["p-free", "tastings"],
  ]);
  for (const [i, product] of products.entries()) {
    const expected = placement.get(product.id) ?? "other-purchases";
    if (pages.get(product.storePageId).urlSlug !== expected)
      return failure("getProducts", `/products/${i}/storePageId`);
  }
  for (const [i, id] of ["p-physical", "p-service", "p-gift_card"].entries()) {
    if (products[i]?.id !== id) return failure("getProducts", "/products");
  }
  const [bowl, service] = products;
  if (bowl.isVisible) return failure("getProducts", "/products/0/isVisible");
  const [first, second] = bowl.variants;
  if (!second) return failure("getProducts", "/products/0/variants");
  if (first.sku === second.sku) return failure("getProducts", "/products/0/variants/1/sku");
  const examples = [
    { variant: first, id: "v-physical", unlimited: false },
    { variant: service.variants[0], id: "v-service", unlimited: true },
  ];
  for (const [i, { variant, id, unlimited }] of examples.entries()) {
    if (variant?.id !== id) return failure("getProducts", `/products/${i}/variants`);
    if (id !== inventory[i]?.variantId)
      return failure("getInventoryItems", `/inventory/${i}/variantId`);
    if (variant.stock.quantity !== 0)
      return failure("getProducts", `/products/${i}/variants/0/stock/quantity`);
    if (variant.stock.unlimited !== unlimited)
      return failure("getProducts", `/products/${i}/variants/0/stock/unlimited`);
  }
  return null;
}

export function checkCatalog(input, validate) {
  for (const operation of ["getStorePages", "getProducts", "getInventoryItems"]) {
    const error = validate(operation, input[operation]);
    if (error) return error;
    if (input[operation].pagination.hasNextPage)
      return failure(operation, "/pagination/hasNextPage");
  }
  for (const page of Object.values(input.getOrders)) {
    const error = validate("getOrders", page);
    if (error) return error;
  }
  const pages = new Map();
  for (const [i, page] of input.getStorePages.storePages.entries()) {
    if (!page.id.trim()) return failure("getStorePages", `/storePages/${i}/id`);
    if (pages.has(page.id)) return failure("getStorePages", `/storePages/${i}/id`, "DUPLICATE_ID");
    pages.set(page.id, page);
  }
  const { products } = input.getProducts;
  const { inventory } = input.getInventoryItems;
  const variants = new Map();
  return (
    checkProducts(pages, products, variants) ??
    checkStock(inventory, variants) ??
    checkPurchases(input.getOrders, variants) ??
    checkCoverage(pages, products, inventory)
  );
}
