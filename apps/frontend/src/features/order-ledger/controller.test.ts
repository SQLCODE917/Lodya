import type { Order } from "@lodya/core";
import { describe, expect, it } from "vitest";

import { INITIAL_ORDER_LEDGER_STATE, reduceOrderLedger } from "./controller.js";

const ORDER = { orderNumber: "1001" } as Order;

describe("Order Ledger controller", () => {
  it("records loaded Orders and failures", () => {
    expect(
      reduceOrderLedger(INITIAL_ORDER_LEDGER_STATE, {
        type: "loaded",
        result: { orders: [ORDER], page: 0, total: 1 },
      }),
    ).toEqual({ ...INITIAL_ORDER_LEDGER_STATE, orders: [ORDER], total: 1, phase: "ready" });
    expect(reduceOrderLedger(INITIAL_ORDER_LEDGER_STATE, { type: "failed" }).phase).toBe("failed");
  });
});

it("retains saved orders across a failed refresh and accepts new orders on retry", () => {
  const ready = reduceOrderLedger(INITIAL_ORDER_LEDGER_STATE, {
    type: "loaded",
    result: { orders: [ORDER], page: 0, total: 1 },
  });
  const failed = reduceOrderLedger(ready, { type: "failed" });
  expect(failed).toEqual({ ...ready, phase: "failed" });
  const orders = [ORDER, { ...ORDER, orderNumber: "1002" }];
  expect(
    reduceOrderLedger(failed, { type: "loaded", result: { orders, total: 2, page: 0 } }),
  ).toEqual({ ...ready, orders, total: 2 });
});
it("normalizes a new search and clears the selection", () => {
  const selected = reduceOrderLedger(INITIAL_ORDER_LEDGER_STATE, { type: "select", line: 23 });
  expect(reduceOrderLedger(selected, { type: "search", value: "  Ada   Chan " })).toMatchObject({
    search: "ada chan",
    selected: null,
  });
});
