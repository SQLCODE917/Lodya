import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import { createSquarespaceTransport } from "../../fixtures/squarespace/transport.mjs";
import { purchaseRange, weeklyOrders } from "../../fixtures/squarespace/variations.mjs";

test("order variations v1 reproduce the weekly and overlap purchases in source order", () => {
  const orders = [...weeklyOrders(), ...purchaseRange(20, 45)];
  assert.equal(
    createHash("sha256").update(JSON.stringify(orders)).digest("hex"),
    "1687739db39550525107af2237fa638a4498e24accd15b0a0a5da494dc9cd614",
  );
  createSquarespaceTransport({ orders });
  orders[0].lineItems[0].sku = "private";
  assert.throws(() => createSquarespaceTransport({ orders }), {
    message:
      '{"operation":"getOrders","code":"REFERENCE_MISMATCH","pointer":"/result/0/lineItems/0/sku"}',
  });
  assert.deepEqual(
    weeklyOrders()[0].lineItems.map((line) => line.sku),
    ["PLAN-DAILY", "PLAN-REVIEW"],
  );
});

test("variations fail before filtering or paging on incomplete records and conflicting identities", () => {
  const orders = purchaseRange(20, 21);
  const start = () => createSquarespaceTransport({ orders, through: 0, pageSize: 1 });
  start();
  orders[1].id = orders[0].id;
  assert.throws(start, {
    message: '{"operation":"getOrders","code":"DUPLICATE_ID","pointer":"/result/1/id"}',
  });
  orders[1].id = "order-21";
  delete orders[1].billingAddress;
  assert.throws(start, {
    message:
      '{"operation":"getOrders","code":"FIELD_MISSING","pointer":"/result/1/billingAddress"}',
  });
});
