import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import { loadContract } from "../../fixtures/squarespace/contract.mjs";

const validate = loadContract();
const root = new URL("../../fixtures/squarespace/", import.meta.url);

function readPage(operation, file) {
  try {
    return JSON.parse(readFileSync(new URL(file, root), "utf8"));
  } catch {
    // JSON.parse errors can contain fragments of the original response.
    assert.fail(JSON.stringify({ operation, code: "FIELD_VALUE", pointer: "" }));
  }
}

const examples = [
  ["getOrders", "orders", "result"],
  ["getStorePages", "catalog/store-pages", "storePages"],
  ["getProducts", "catalog/products", "products"],
  ["getInventoryItems", "catalog/inventory", "inventory"],
];

for (const [operation, directory, array] of examples) {
  const files = readdirSync(new URL(directory, root), { recursive: true })
    .filter((file) => file.endsWith(".json"))
    .sort();
  assert.ok(files.length, operation);
  for (const [i, file] of files.entries()) {
    test(`${operation} success page ${i + 1} passes unchanged`, () => {
      const page = readPage(operation, `${directory}/${file}`);
      const before = JSON.stringify(page);
      assert.equal(validate(operation, page), null);
      assert.ok(JSON.stringify(page) === before, "validation mutated a page");
    });
  }
  test(`${operation} requires its array even on an empty page`, () => {
    const page = {
      [array]: [],
      pagination: { hasNextPage: false, nextPageCursor: null, nextPageUrl: null },
    };
    reject(operation, page, `/${array}`, undefined, "FIELD_MISSING");
    reject(operation, page, "/pagination", undefined, "FIELD_MISSING");
    reject(operation, page, "/pagination/hasNextPage", "false");
  });
}

// All mutation paths use literal schema keys and numeric array positions.
function withField(base, path, value) {
  const copy = structuredClone(base);
  const parts = path.slice(1).split("/");
  const key = parts.pop();
  const parent = parts.reduce((node, part) => node[part], copy);
  assert.ok(Object.hasOwn(parent, key), path);
  if (value === undefined) delete parent[key];
  else parent[key] = value;
  return copy;
}

function reject(operation, base, pointer, value, code = "FIELD_TYPE") {
  assert.equal(validate(operation, base), null);
  const page = withField(base, pointer, value);
  assert.deepEqual(validate(operation, page), { operation, code, pointer });
}

function orderPage() {
  return readPage("getOrders", "orders/two-services.json");
}

function productPage() {
  return readPage("getProducts", "catalog/products/sample.json");
}

test("a continuation needs two nonempty strings, a terminal page also accepts two nulls", () => {
  const orders = orderPage();
  const strings = { nextPageCursor: "private-cursor", nextPageUrl: "https://example.test/private" };
  const continuing = { ...orders, pagination: { hasNextPage: true, ...strings } };
  const terminal = { ...orders, pagination: { hasNextPage: false, ...strings } };
  for (const key of Object.keys(strings)) {
    const path = `/pagination/${key}`;
    reject("getOrders", continuing, path, null);
    reject("getOrders", continuing, path, "", "FIELD_VALUE");
    reject("getOrders", terminal, path, null);
    reject("getOrders", orders, path, undefined, "FIELD_MISSING");
  }
});

test("a null shipping address cannot mask a malformed second line or a test Order", () => {
  const orders = orderPage();
  const [first, second] = orders.result[0].lineItems;
  assert.ok(
    first.customizations === null &&
      Array.isArray(second.customizations) &&
      !second.customizations.length,
  );
  assert.ok(orders.result[0].shippingAddress === null);
  const quantity = "/result/0/lineItems/1/quantity";
  reject("getOrders", orders, quantity, "2");
  reject("getOrders", orders, quantity, 1.5);
  reject("getOrders", orders, quantity, 0, "FIELD_VALUE");
  reject("getOrders", orders, "/result/0/lineItems", [], "FIELD_VALUE");
  reject("getOrders", orders, "/result/0/shippingAddress", "");
  reject("getOrders", orders, "/result/0/lineItems/0/customizations", {});
  reject("getOrders", orders, "/result/0/shippingOptionServiceType", "INVALID", "FIELD_VALUE");
  const testPage = {
    ...orders,
    result: [
      ...orders.result,
      { ...orders.result[0], id: "order-101", orderNumber: "101", testmode: true },
    ],
  };
  reject("getOrders", testPage, "/result/1/customerEmail", undefined, "FIELD_MISSING");
});

test("form answers require label and value, extra provider fields survive", () => {
  const page = orderPage();
  const order = page.result[0];
  order.extra = { unknown: "private" };
  order.formSubmission = [{ label: "Day", value: "Monday" }];
  order.lineItems[1].customizations = [{ label: "Name", value: "private" }];
  reject("getOrders", page, "/result/0/formSubmission/0/label", undefined, "FIELD_MISSING");
  reject(
    "getOrders",
    page,
    "/result/0/lineItems/1/customizations/0/value",
    undefined,
    "FIELD_MISSING",
  );
  assert.ok(order.extra.unknown === "private");
});

function checkNulls(operation, base, parent, keys) {
  for (const key of keys) {
    const path = `${parent}/${key}`;
    const nullable = withField(base, path, null);
    reject(operation, nullable, path, false);
    reject(operation, nullable, path, undefined, "FIELD_MISSING");
  }
}

test("nullable Order fields still require presence and the right type", () => {
  const orders = orderPage();
  checkNulls("getOrders", orders, "/result/0", [
    "externalOrderReference",
    "formSubmission",
    "fulfilledOn",
    "shippingAddress",
    "shippingOptionName",
    "shippingOptionServiceType",
  ]);
  checkNulls("getOrders", orders, "/result/0/billingAddress", [
    "address1",
    "address2",
    "city",
    "postalCode",
    "state",
  ]);
  checkNulls("getOrders", orders, "/result/0/lineItems/0", ["customizations", "imageUrl"]);
  const shipped = withField(orders, "/result/0/shippingAddress", orders.result[0].billingAddress);
  checkNulls("getOrders", shipped, "/result/0/shippingAddress", ["address2"]);
  reject("getOrders", shipped, "/result/0/shippingAddress/address1", null);
});

test("monetary values use either the published pair or a currency code and decimal string", () => {
  const orders = orderPage();
  const path = "/result/0/grandTotal";
  const published = withField(orders, path, { currency: { currencyCode: "USD" }, value: 24 });
  reject("getOrders", published, `${path}/value`, "24.00");
  reject("getOrders", published, `${path}/currency`, undefined, "FIELD_MISSING");
  reject("getOrders", orders, `${path}/value`, 24);
  reject("getOrders", orders, `${path}/value`, undefined, "FIELD_MISSING");
  reject("getOrders", orders, `${path}/currency`, false);
  reject("getOrders", orders, `${path}/currency`, "usd", "FIELD_VALUE");
  for (const value of ["24 ", "1e3", "NaN", ".5", "1.", "+1", "1\n"]) {
    reject("getOrders", orders, `${path}/value`, value, "FIELD_VALUE");
  }
  for (const value of ["-1.25", "0"]) {
    assert.equal(validate("getOrders", withField(orders, `${path}/value`, value)), null);
  }
});

test("gallery alt text, product and variant nulls stay scoped to the observed fields", () => {
  const products = productPage();
  for (const i of [0, 1, 2]) {
    const product = `/products/${i}`;
    checkNulls("getProducts", products, product, ["seoOptions"]);
    checkNulls("getProducts", products, `${product}/variants/0`, ["image"]);
    reject("getProducts", products, `${product}/variants/0/sku`, undefined, "FIELD_MISSING");
  }
  reject("getProducts", products, "/products/0/images/0/altText", false);
  checkNulls("getProducts", products, "/products/0/variants/0", ["gtin", "mpn"]);
  const path = "/products/0/variants/0/image";
  const withImage = withField(products, path, {
    ...products.products[0].images[0],
    altText: "Bowl",
  });
  reject("getProducts", withImage, `${path}/altText`, null);
});

test("product type selects one schema and its variant requirements", () => {
  const products = productPage();
  reject("getProducts", products, "/products/0/type", "DIGITAL", "FIELD_VALUE");
  reject("getProducts", products, "/products/0/type", undefined, "FIELD_MISSING");
  reject("getProducts", products, "/products/0/type", null);
  reject("getProducts", products, "/products/1/variants/0/stock", undefined, "FIELD_MISSING");
  const stores = readPage("getStorePages", "catalog/store-pages/sample.json");
  const inventory = readPage("getInventoryItems", "catalog/inventory/sample.json");
  reject("getStorePages", stores, "/storePages/0/isEnabled", undefined, "FIELD_MISSING");
  reject("getInventoryItems", inventory, "/inventory/0/quantity", "0");
});

test("diagnostics omit unknown names, dynamic keys, URLs, credentials and values", () => {
  const products = productPage();
  const orders = orderPage();
  const secret = "Bearer private@example.test";
  assert.deepEqual(validate(secret, orders), { code: "UNKNOWN_OPERATION", pointer: "" });
  reject("getOrders", orders, "/result/0/lineItems/1/quantity", secret);
  const pointer = "/products/0/variants/0/attributes";
  const page = withField(products, pointer, { [`https://example.test/${secret}`]: false });
  assert.deepEqual(validate("getProducts", page), {
    operation: "getProducts",
    code: "FIELD_TYPE",
    pointer,
  });
});

test("missing files, a changed digest and unsafe schema references fail before validation", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "lodya-contract-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const expectFailure = (code) =>
    assert.throws(() => loadContract(pathToFileURL(`${dir}/`)), { code, pointer: "" });
  const manifest = JSON.parse(readFileSync(new URL("snapshot/manifest.json", root), "utf8"));
  const bytes = readFileSync(new URL("snapshot/commerce.json", root), "utf8");
  const saveManifest = () => writeFileSync(join(dir, "manifest.json"), JSON.stringify(manifest));
  expectFailure("SNAPSHOT_MISSING");
  saveManifest();
  expectFailure("SNAPSHOT_MISSING");
  writeFileSync(join(dir, "commerce.json"), `${bytes} `);
  expectFailure("SNAPSHOT_MISMATCH");
  for (const ref of [undefined, "#/components/schemas/Absent", "https://example.test/schema"]) {
    const spec = JSON.parse(bytes);
    spec.paths["/1.0/commerce/orders"].get.responses["200"].content[
      "application/json"
    ].schema.$ref = ref;
    const changed = JSON.stringify(spec);
    writeFileSync(join(dir, "commerce.json"), changed);
    manifest.sha256 = createHash("sha256").update(changed).digest("hex");
    saveManifest();
    expectFailure("SCHEMA_REFERENCE");
  }
});
