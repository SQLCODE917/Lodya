import type { CustomerMenusSnapshot } from "@lodya/core";
import { describe, expect, it } from "vitest";

import { INITIAL_CUSTOMER_MENUS_STATE, reduceCustomerMenus } from "./controller.js";

const SNAPSHOT = { menus: {} } as CustomerMenusSnapshot;

describe("Customer Menus controller", () => {
  it("records loads, day selection, and failures", () => {
    const loaded = reduceCustomerMenus(INITIAL_CUSTOMER_MENUS_STATE, {
      type: "loaded",
      snapshot: SNAPSHOT,
    });
    expect(loaded.phase).toBe("ready");
    expect(reduceCustomerMenus(loaded, { type: "daySelected", day: "tuesday" }).selectedDay).toBe(
      "tuesday",
    );
    expect(reduceCustomerMenus(loaded, { type: "failed" }).phase).toBe("failed");
  });
});
