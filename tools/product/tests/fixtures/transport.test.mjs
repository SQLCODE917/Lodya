import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { isDeepStrictEqual } from "node:util";
import { loadContract } from "../../fixtures/squarespace/contract.mjs";
import { pageFiles, readPage } from "../../fixtures/squarespace/pages.mjs";
import { createSquarespaceTransport } from "../../fixtures/squarespace/transport.mjs";
import { blockNetwork } from "./offline.mjs";

beforeEach(blockNetwork);
const validate = loadContract();
const origin = "https://api.squarespace.com";
const orders = `${origin}/1.0/commerce/orders`;
const stock = `${origin}/1.0/commerce/inventory`;
const lower = "2026-02-12T14:00:00.000Z";
const upper = "2026-02-14T14:00:00.000Z";
const windowQuery = `?modifiedAfter=${lower}&modifiedBefore=${upper}`;
const options = { orderPages: ["people.json", "weekdays.json"], pageSize: 2 };

function get(store, url, init = {}) {
  return store.request(url, { headers: { Authorization: `Bearer ${store.apiKey}` }, ...init });
}

test("the default store serves every original record in fresh, valid pages", async (t) => {
  const store = createSquarespaceTransport({ pageSize: 3 });
  t.after(() => store.assertExpected());
  for (const [operation, url, key] of [
    ["getOrders", orders, "result"],
    ["getProducts", `${origin}/v2/commerce/products`, "products"],
    ["getInventoryItems", stock, "inventory"],
    ["getStorePages", `${origin}/1.0/commerce/store_pages`, "storePages"],
  ]) {
    const expected = pageFiles(operation).flatMap((file) => readPage(operation, file)[key]);
    if (operation === "getOrders")
      expected.sort((a, b) => a.modifiedOn.localeCompare(b.modifiedOn) || a.id.localeCompare(b.id));
    const actual = [];
    let next = url;
    do {
      const response = await get(store, new URL(next));
      assert.equal(response.status, 200);
      const page = await response.json();
      assert.equal(validate(operation, page), null);
      actual.push(...page[key]);
      assert.ok(page[key].length > 0 && page[key].length <= 3 && actual.length <= expected.length);
      const { hasNextPage, nextPageCursor, nextPageUrl } = page.pagination;
      if (hasNextPage) {
        const link = new URL(nextPageUrl);
        assert.ok(link.origin + link.pathname === url && link.searchParams.size === 1);
        assert.ok(
          link.searchParams.get("cursor") === nextPageCursor && link.search.includes("%2B"),
        );
      } else assert.ok(nextPageUrl === null && nextPageCursor === null);
      next = nextPageUrl;
    } while (next);
    assert.ok(isDeepStrictEqual(actual, expected), operation);
  }
});

test("modification windows include the lower bound, exclude the upper bound and break ties by provider ID", async (t) => {
  const store = createSquarespaceTransport(options);
  t.after(() => store.assertExpected());
  const request = new Request(orders + windowQuery, {
    headers: { Authorization: `Bearer ${store.apiKey}` },
  });
  const first = await (await store.request(request)).json();
  assert.ok(first.result.map((o) => o.orderNumber).join(",") === "204,301");
  assert.equal(first.pagination.hasNextPage, false);
  first.result[0].orderNumber = "changed";
  const again = await (await store.request(request)).json();
  assert.ok(again.result[0].orderNumber === "204");
  const empty = await (
    await get(store, `${orders}?modifiedAfter=2026-02-12T14:00:00.001Z&modifiedBefore=${upper}`)
  ).json();
  assert.deepEqual(empty.pagination, {
    hasNextPage: false,
    nextPageCursor: null,
    nextPageUrl: null,
  });
  assert.ok(empty.result.length === 0);
});

test("each cursor freezes one selection across interleaved operations and a later time limit", async (t) => {
  const store = createSquarespaceTransport({ ...options, through: Date.parse(lower) });
  t.after(() => store.assertExpected());
  const first = await (await get(store, orders)).json();
  const replay = await (await get(store, orders)).json();
  assert.ok(isDeepStrictEqual(first.result, replay.result));
  assert.ok(first.pagination.nextPageCursor !== replay.pagination.nextPageCursor);
  const inventory = await (await get(store, stock)).json();
  store.advanceTo(Date.parse(upper));
  const repeat = await (await get(store, orders)).json();
  assert.ok(repeat.pagination.nextPageCursor !== first.pagination.nextPageCursor);
  const more = async (page) => (await get(store, page.pagination.nextPageUrl)).json();
  const oldEnd = await more(await more(first));
  const newEnd = await more(await more(repeat));
  assert.ok(oldEnd.result.length === 1 && newEnd.result.length === 2);
  assert.ok(!oldEnd.pagination.hasNextPage && !newEnd.pagination.hasNextPage);
  const nextStock = await more(inventory);
  assert.ok(
    nextStock.inventory[0].variantId ===
      readPage("getInventoryItems", "sample.json").inventory[2].variantId,
  );
});

test("one planned failure affects only its selected operation and scenario", async (t) => {
  const store = createSquarespaceTransport(options);
  const other = createSquarespaceTransport(options);
  t.after(() => {
    store.assertExpected();
    other.assertExpected();
  });
  store.failOnce("getOrders", 1);
  assert.equal((await get(store, stock)).status, 200);
  assert.equal((await get(other, orders)).status, 200);
  assert.equal((await get(store, orders)).status, 503);
  assert.equal((await get(store, orders)).status, 200);
  assert.deepEqual(
    store.requests.map((r) => r.outcome),
    ["OK", "PLANNED_FAILURE", "OK"],
  );
});

async function reject(store, url, code, init) {
  await assert.rejects(get(store, url, init), (error) => {
    assert.equal(error.code, code);
    const diagnostic = JSON.parse(error.message);
    assert.ok(Object.keys(diagnostic).every((key) => ["operation", "page", "code"].includes(key)));
    assert.ok(
      !["private", store.apiKey, lower, upper, "fixture+", "https:"].some((value) =>
        error.message.includes(value),
      ),
    );
    return true;
  });
  assert.throws(() => store.assertExpected(), { code });
  assert.equal(store.requests.at(-1).outcome, code);
  const evidence = JSON.stringify(store.requests);
  assert.ok(
    !["private", "https:", store.apiKey, "Bearer", "cursor="].some((value) =>
      evidence.includes(value),
    ),
  );
}

test("request failures are observable and omit private values", async () => {
  for (const [url, init, code] of [
    ["https://private.example.test/1.0/commerce/orders", {}, "UNEXPECTED_REQUEST"],
    [`${origin}/private`, {}, "UNEXPECTED_REQUEST"],
    [orders, { method: "POST" }, "UNEXPECTED_REQUEST"],
    [orders, { headers: {} }, "INVALID_CREDENTIAL"],
    [orders, { headers: { Authorization: "Bearer private" } }, "INVALID_CREDENTIAL"],
    [`${orders}?private=true`, {}, "INVALID_QUERY"],
    [`${orders}?modifiedAfter=${lower}`, {}, "INVALID_QUERY"],
    [`${orders}?modifiedBefore=${lower}&modifiedAfter=${upper}`, {}, "INVALID_QUERY"],
    [`${orders}?modifiedBefore=${lower}&modifiedAfter=${lower}`, {}, "INVALID_QUERY"],
    [`${orders + windowQuery}&modifiedAfter=${lower}`, {}, "INVALID_QUERY"],
    [
      `${orders}?modifiedAfter=2026-02-30T14:00:00Z&modifiedBefore=2026-03-04T14:00:00Z`,
      {},
      "INVALID_QUERY",
    ],
    [stock + windowQuery, {}, "INVALID_QUERY"],
    [`${orders}?cursor=one&cursor=two`, {}, "INVALID_QUERY"],
    [`${orders}?cursor=`, {}, "INVALID_CURSOR"],
    [`${orders}?cursor=private`, {}, "INVALID_CURSOR"],
  ]) {
    const store = createSquarespaceTransport(options);
    assert.equal((await get(store, url.startsWith(stock) ? stock : orders)).status, 200);
    await reject(store, url, code, init);
  }
});

test("tokens cannot cross operations or scenarios, change windows, or be consumed twice", async () => {
  for (const change of ["operation", "scenario", "window", "repeat"]) {
    const store = createSquarespaceTransport(options);
    const first = await (await get(store, orders)).json();
    const next = first.pagination.nextPageUrl;
    if (change === "scenario") {
      const other = createSquarespaceTransport(options);
      await get(other, orders);
      await reject(other, next, "INVALID_CURSOR");
    }
    if (change === "operation") await reject(store, next.replace(orders, stock), "INVALID_CURSOR");
    if (change === "window") await reject(store, `${next}&modifiedAfter=${lower}`, "INVALID_QUERY");
    assert.equal((await get(store, next)).status, 200);
    if (change === "repeat") await reject(store, next, "INVALID_CURSOR");
  }
});

test("the scenario accepts only named examples, positive sizes and forward time", () => {
  for (const config of [
    { pageSize: 0 },
    { pageSize: 1.5 },
    { orderPages: ["../private.json"] },
    { orderPages: ["people.json", "people.json"] },
  ]) {
    assert.throws(() => createSquarespaceTransport(config), { message: "INVALID_SCENARIO" });
  }
  const store = createSquarespaceTransport({ ...options, through: Date.parse(upper) });
  assert.throws(() => store.advanceTo(Date.parse(lower)), { message: "INVALID_SCENARIO" });
  assert.throws(() => store.failOnce("private", 1), { message: "INVALID_SCENARIO" });
  assert.throws(() => store.failOnce("getOrders", 0), { message: "INVALID_SCENARIO" });
});
