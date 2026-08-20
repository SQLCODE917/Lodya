import { describe, expect, it } from "vitest";

import type { CustomerMenu, PlanningScope, ServiceDate } from "@lodya/domain";

import { FakeKitchenDayPlanner, FakePriorCustomerMenuReader } from "./fake-planning.js";

const CUSTOMER_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const SUBSCRIPTION_ID = "66666666-6666-4666-8666-666666666666";

describe("planning fakes", () => {
  it("records the one coordinated scope and preserves the configured Planner result", () => {
    const result = Object.freeze({
      kind: "infeasible" as const,
      exploredNodes: 3,
      plannerVersion: "fake-v1",
    });
    const planner = new FakeKitchenDayPlanner("fake-v1", result);
    const scope = { serviceDate: "2026-03-02" } as PlanningScope;
    expect(planner.plan(scope)).toBe(result);
    expect(planner.planningScopes).toEqual([scope]);
  });

  it("loads exact Customer-and-date history and records misses", async () => {
    const menu = {
      serviceDate: "2026-03-01",
      subscriptionId: SUBSCRIPTION_ID,
      customerId: CUSTOMER_ID,
      plannedMeals: [],
    } as unknown as CustomerMenu;
    const reader = new FakePriorCustomerMenuReader([menu]);
    expect(await reader.findCustomerMenu(menu.customerId, menu.serviceDate)).toBe(menu);
    expect(await reader.findCustomerMenu(menu.customerId, "2026-02-28" as ServiceDate)).toBeNull();
    expect(reader.calls).toEqual([
      { customerId: CUSTOMER_ID, serviceDate: "2026-03-01" },
      { customerId: CUSTOMER_ID, serviceDate: "2026-02-28" },
    ]);
  });

  it("can add history after construction", async () => {
    const reader = new FakePriorCustomerMenuReader();
    const menu = {
      serviceDate: "2026-03-01",
      subscriptionId: SUBSCRIPTION_ID,
      customerId: CUSTOMER_ID,
      plannedMeals: [],
    } as unknown as CustomerMenu;
    reader.set(menu);
    expect(await reader.findCustomerMenu(menu.customerId, menu.serviceDate)).toBe(menu);
  });
});
