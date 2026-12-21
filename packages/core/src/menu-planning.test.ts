import { expect, it } from "vitest";
import { planMenu } from "./menu-planning.js";
it("leaves the week's deliveries untouched and produces no draft", () => {
  const week = { from: "2026-12-21", through: "2026-12-28" };
  const demand = [
    {
      date: week.from,
      customerId: "customer",
      lineIds: [1],
      mealPlanDay: 2,
      status: "delivery" as const,
    },
  ];
  const before = structuredClone(demand);
  expect(planMenu(week, demand)).toBe("not implemented");
  expect(demand).toEqual(before);
  expect(planMenu(week, [])).toBe("not implemented");
});
