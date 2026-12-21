import assert from "node:assert/strict";
import { test } from "node:test";
import { loadContract } from "../../fixtures/squarespace/contract.mjs";
import { pageFiles, readPage } from "../../fixtures/squarespace/pages.mjs";
import { checkCatalog } from "./check-catalog.mjs";

const validate = loadContract();

function examples() {
  const input = { getOrders: {} };
  for (const operation of ["getStorePages", "getProducts", "getInventoryItems"]) {
    assert.ok(pageFiles(operation).length === 1, operation);
    input[operation] = readPage(operation, "sample.json");
  }
  for (const file of pageFiles("getOrders")) input.getOrders[file] = readPage("getOrders", file);
  return input;
}

test("all catalog links and current and historical purchases pass unchanged", () => {
  const input = examples();
  const before = JSON.stringify(input);
  assert.equal(checkCatalog(input, validate), null);
  assert.ok(JSON.stringify(input) === before, "catalog check changed an input");
});

test("a bad quantity keeps the A1 diagnostic before any stock comparison", () => {
  const input = examples();
  assert.equal(checkCatalog(input, validate), null);
  input.getInventoryItems.inventory[0].quantity = "0";
  assert.deepEqual(checkCatalog(input, validate), {
    operation: "getInventoryItems",
    code: "FIELD_TYPE",
    pointer: "/inventory/0/quantity",
  });
});

function reject(
  operation,
  code,
  pointer,
  change,
  fixture = "sample.json",
  changedOperation = operation,
) {
  const input = examples();
  assert.equal(checkCatalog(input, validate), null);
  const page =
    changedOperation === "getOrders" ? input.getOrders[fixture] : input[changedOperation];
  change(page);
  assert.equal(validate(changedOperation, page), null);
  assert.deepEqual(checkCatalog(input, validate), { operation, fixture, code, pointer });
}

test("page, product, variant and inventory IDs are unique within their own scopes", () => {
  reject("getStorePages", "DUPLICATE_ID", "/storePages/1/id", ({ storePages: p }) => {
    p[1].id = p[0].id;
  });
  reject("getProducts", "DUPLICATE_ID", "/products/1/id", ({ products: p }) => {
    p[1].id = p[0].id;
  });
  reject("getProducts", "DUPLICATE_ID", "/products/0/variants/1/id", ({ products: p }) => {
    p[0].variants[1].id = p[0].variants[0].id;
  });
  reject("getProducts", "DUPLICATE_ID", "/products/1/variants/0/id", ({ products: p }) => {
    p[1].variants[0].id = p[0].variants[0].id;
  });
  reject("getInventoryItems", "DUPLICATE_ID", "/inventory/1/variantId", ({ inventory: i }) => {
    i[1].variantId = i[0].variantId;
  });
});

test("reference checks reject broken parent links, blank identities and wrong SKUs", () => {
  reject("getProducts", "UNKNOWN_REFERENCE", "/products/0/storePageId", ({ products }) => {
    products[0].storePageId = "unknown";
  });
  reject("getStorePages", "SCENARIO_MISMATCH", "/storePages/0/id", ({ storePages }) => {
    storePages[0].id = " ";
  });
  reject("getProducts", "SCENARIO_MISMATCH", "/products/0/id", ({ products }) => {
    products[0].id = "";
  });
  reject("getProducts", "SCENARIO_MISMATCH", "/products/0/variants/0/id", ({ products }) => {
    products[0].variants[0].id = "";
  });
  reject("getProducts", "SCENARIO_MISMATCH", "/products/0/variants/0/sku", ({ products }) => {
    products[0].variants[0].sku = " ";
  });
  reject("getInventoryItems", "UNKNOWN_REFERENCE", "/inventory/0/variantId", ({ inventory }) => {
    inventory[0].variantId = "private@example.test";
  });
  reject("getInventoryItems", "REFERENCE_MISMATCH", "/inventory/0/sku", ({ inventory }) => {
    inventory[0].sku = inventory[1].sku;
  });
});

test("finite zero and unlimited zero need matching stock, while gift cards have no row", () => {
  reject("getInventoryItems", "STOCK_MISMATCH", "/inventory/0/quantity", ({ inventory }) => {
    inventory[0].quantity = 1;
  });
  reject("getInventoryItems", "STOCK_MISMATCH", "/inventory/1/isUnlimited", ({ inventory }) => {
    inventory[1].isUnlimited = false;
  });
  reject(
    "getProducts",
    "MISSING_INVENTORY",
    "/products/0/variants/0/id",
    ({ inventory }) => inventory.shift(),
    "sample.json",
    "getInventoryItems",
  );
});

test("the catalog preserves separate pages, the hidden bowl and a stockless gift card", () => {
  reject("getStorePages", "SCENARIO_MISMATCH", "/storePages/2/isEnabled", ({ storePages }) => {
    storePages[2].isEnabled = false;
  });
  reject("getStorePages", "SCENARIO_MISMATCH", "/storePages/1/urlSlug", ({ storePages }) => {
    storePages[1].urlSlug = "meal-order";
  });
  reject("getProducts", "SCENARIO_MISMATCH", "/products/0/isVisible", ({ products }) => {
    products[0].isVisible = true;
  });
  for (const index of [2, 3]) {
    reject("getProducts", "SCENARIO_MISMATCH", `/products/${index}/storePageId`, ({ products }) => {
      products[index].storePageId = products[0].storePageId;
    });
  }
  reject("getInventoryItems", "SCENARIO_MISMATCH", "/inventory/1/variantId", ({ inventory }) => {
    inventory.splice(1, 0, { ...inventory[0], variantId: "v-gift_card", sku: "GIFT_CARD-1" });
  });
  reject("getStorePages", "SCENARIO_MISMATCH", "/pagination/hasNextPage", (page) => {
    page.pagination = {
      hasNextPage: true,
      nextPageCursor: "private",
      nextPageUrl: "https://example.test/private",
    };
  });
});

test("a reused SKU never excuses a missing variant on a different Order or line", () => {
  const at = "/result/0/lineItems/0";
  for (const id of ["v-retired", "v-former"]) {
    reject(
      "getOrders",
      "UNKNOWN_REFERENCE",
      `${at}/variantId`,
      ({ result }) => {
        result[0].lineItems[0].variantId = id;
      },
      "weekdays.json",
    );
  }
  for (const key of ["id", "line"]) {
    reject(
      "getOrders",
      "UNKNOWN_REFERENCE",
      "/result/2/lineItems/0/variantId",
      ({ result }) => {
        const target = key === "id" ? result[2] : result[2].lineItems[0];
        target.id = "unrelated";
      },
      "history.json",
    );
  }
  reject(
    "getOrders",
    "REFERENCE_MISMATCH",
    "/result/2/lineItems/0/variantId",
    ({ result }) => {
      result[2].lineItems[0].variantId = "v-physical";
    },
    "history.json",
  );
});

test("each current variant needs the right product, SKU and line type, including test Orders", () => {
  for (const key of ["productId", "sku", "lineItemType"]) {
    reject(
      "getOrders",
      "REFERENCE_MISMATCH",
      `/result/0/lineItems/1/${key}`,
      ({ result }) => {
        result[0].lineItems[1][key] = "private-value";
      },
      "weekdays.json",
    );
  }
  reject(
    "getOrders",
    "UNKNOWN_REFERENCE",
    "/result/3/lineItems/0/variantId",
    ({ result }) => {
      result[3].lineItems[0].variantId = "unlisted";
    },
    "weekdays.json",
  );
});

test("historical variant IDs and the discontinued SKU stay outside the catalog", () => {
  // A gift card has no dependent stock record. Adding another variant isolates the ID or SKU.
  for (const [key, value] of [
    ["id", "v-former"],
    ["id", "v-retired"],
    ["sku", "PAST-BOWL"],
  ]) {
    reject("getProducts", "SCENARIO_MISMATCH", `/products/2/variants/1/${key}`, ({ products }) => {
      const variants = products[2].variants;
      variants.push({ ...variants[0], id: "v-another", sku: "OTHER-CARD", [key]: value });
    });
  }
});
