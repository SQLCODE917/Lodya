import { it, expect } from "vitest";
import { INITIAL_SYNC, retrySync, finishSync } from "./controller.js";

it("blocks concurrent retries and refreshes only the affected views", () => {
  const report = {
    changed: false,
    added: 0,
    existing: 0,
    pages: 1,
    testOrders: 0,
    errors: [],
    warnings: [],
  };
  const catalog = { status: "cached", failure: "offline" } as const;
  const failed = finishSync(INITIAL_SYNC, { report, catalog });
  expect(failed.invalidate).toBeNull();
  expect(retrySync(failed.state)).toEqual(INITIAL_SYNC);
  expect(retrySync(INITIAL_SYNC)).toBeNull();
  expect(finishSync(INITIAL_SYNC, { report, catalog: null }).invalidate).toBe("catalog");
  expect(
    finishSync(INITIAL_SYNC, {
      report,
      catalog: { status: "updated", mealSkusChanged: true, products: 1, inventory: 1 },
    }).invalidate,
  ).toBe("catalog");
  expect(
    finishSync(INITIAL_SYNC, {
      report: { ...report, existing: 5 },
      catalog: { status: "updated", mealSkusChanged: false, products: 20, inventory: 40 },
    }).invalidate,
  ).toBeNull();
  expect(finishSync(INITIAL_SYNC, { report: null, catalog }).invalidate).toBe("orders");
  expect(
    finishSync(INITIAL_SYNC, { report: { ...report, changed: true, added: 1 }, catalog })
      .invalidate,
  ).toBe("orders");
  expect(
    finishSync(INITIAL_SYNC, { report: { ...report, existing: 1 }, catalog }).invalidate,
  ).toBeNull();
  expect(
    finishSync(INITIAL_SYNC, { report: { ...report, changed: true, existing: 1 }, catalog })
      .invalidate,
  ).toBe("orders");
  expect(finishSync({ ...INITIAL_SYNC, ledgerFailed: true }, { report, catalog }).invalidate).toBe(
    "orders",
  );
});
