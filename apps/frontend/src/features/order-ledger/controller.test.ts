import type { Order } from "@lodya/core";
import { describe, expect, it } from "vitest";

import { INITIAL_ORDER_LEDGER_STATE, reduceOrderLedger } from "./controller.js";

const ORDER = { orderNumber: "1001" } as Order;

describe("Order Ledger controller", () => {
  it("records loaded Orders and failures", () => {
    expect(
      reduceOrderLedger(INITIAL_ORDER_LEDGER_STATE, { type: "loaded", orders: [ORDER] }),
    ).toEqual({ orders: [ORDER], phase: "ready" });
    expect(reduceOrderLedger(INITIAL_ORDER_LEDGER_STATE, { type: "failed" }).phase).toBe("failed");
  });
});

it("retains saved orders across a failed refresh and accepts new orders on retry", () => {
  const ready = reduceOrderLedger(INITIAL_ORDER_LEDGER_STATE, { type: "loaded", orders: [ORDER] });
  const pending = reduceOrderLedger(ready, { type: "fetching" });
  expect(pending).toEqual({ ...ready, intake: "pending" });
  const failed = reduceOrderLedger(reduceOrderLedger(pending, { type: "finished", report: null }), {
    type: "failed",
  });
  expect(failed).toEqual({ ...ready, phase: "failed", intake: { report: null } });
  const report = { added: 1, existing: 1, testOrders: 0, pages: 1, warnings: [], errors: [] };
  const orders = [ORDER, { ...ORDER, orderNumber: "1002" }];
  const synced = reduceOrderLedger(failed, { type: "finished", report });
  expect(reduceOrderLedger(synced, { type: "loaded", orders })).toEqual({
    phase: "ready",
    orders,
    intake: { report },
  });
});
