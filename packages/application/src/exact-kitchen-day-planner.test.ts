import { describe, expect, it } from "vitest";

import { createExactKitchenDayPlanner } from "./exact-kitchen-day-planner.js";
import {
  createPlanningCustomer,
  createPlanningEntry,
  createPlanningRecipe,
  createPlanningScope,
  createPriorCustomerMenu,
  createTemplateDay,
} from "./planning-test-fixtures.js";

describe("exact coordinated Kitchen Day Planner", () => {
  it("returns immutable empty success without exploring a node", () => {
    const result = createExactKitchenDayPlanner().plan(createPlanningScope([], [], 0));
    expect(result).toEqual({
      kind: "success",
      kitchenDayPlan: { serviceDate: "2026-03-02", customerMenus: [] },
      dailyDishCount: 0,
      exploredNodes: 0,
      plannerVersion: "lodya-exact-v1",
    });
    expect(Object.isFrozen(result)).toBe(true);
    if (result.kind === "success") expect(Object.isFrozen(result.kitchenDayPlan)).toBe(true);
  });

  it("applies valid Fixed Recipes without spending Search Budget", () => {
    const shared = createPlanningRecipe(1, ["BREAKFAST", "LUNCH"]);
    const entries = [
      createPlanningEntry(1, createTemplateDay({ BREAKFAST: 1 }, { BREAKFAST: [shared.id] })),
      createPlanningEntry(2, createTemplateDay({ LUNCH: 1 }, { LUNCH: [shared.id] })),
    ];
    const result = createExactKitchenDayPlanner().plan(createPlanningScope(entries, [shared], 0));
    expect(result.kind).toBe("success");
    if (result.kind !== "success") return;
    expect(result.dailyDishCount).toBe(1);
    expect(result.exploredNodes).toBe(0);
    expect(result.kitchenDayPlan.customerMenus[0]?.plannedMeals[0]?.recipeIds).toEqual([shared.id]);
    expect(result.kitchenDayPlan.customerMenus[1]?.plannedMeals[1]?.recipeIds).toEqual([shared.id]);
  });

  it("rejects incompatible Fixed assignments as zero-node infeasibility", () => {
    const lunch = createPlanningRecipe(1, ["LUNCH"]);
    const entry = createPlanningEntry(
      1,
      createTemplateDay({ BREAKFAST: 1 }, { BREAKFAST: [lunch.id] }),
    );
    expect(createExactKitchenDayPlanner().plan(createPlanningScope([entry], [lunch], 0))).toEqual({
      kind: "infeasible",
      exploredNodes: 0,
      plannerVersion: "lodya-exact-v1",
    });
  });

  it("minimizes shared Dishes globally and uses identifier order for equal optima", () => {
    const first = createPlanningRecipe(1, ["BREAKFAST"], { name: "Zulu" });
    const second = createPlanningRecipe(2, ["BREAKFAST"], { name: "Alpha" });
    const scope = createPlanningScope(
      [createPlanningEntry(1), createPlanningEntry(2)],
      [second, first],
    );
    const planner = createExactKitchenDayPlanner();
    const result = planner.plan(scope);
    expect(result.kind).toBe("success");
    if (result.kind !== "success") return;
    expect(result.dailyDishCount).toBe(1);
    expect(result.exploredNodes).toBe(6);
    expect(
      result.kitchenDayPlan.customerMenus.map((menu) => menu.plannedMeals[0]?.recipeIds[0]),
    ).toEqual([first.id, first.id]);

    const renamedFirst = { ...first, name: "A renamed last" };
    const renamedSecond = { ...second, name: "Z renamed first" };
    const renamed = planner.plan(createPlanningScope(scope.entries, [renamedSecond, renamedFirst]));
    expect(renamed).toEqual(result);
    expect(JSON.stringify(planner.plan(scope))).toBe(JSON.stringify(result));
  });

  it("distinguishes exact budget completion from best-found-but-unproven exhaustion", () => {
    const recipes = [createPlanningRecipe(1), createPlanningRecipe(2)];
    const entries = [createPlanningEntry(1), createPlanningEntry(2)];
    const planner = createExactKitchenDayPlanner();
    expect(planner.plan(createPlanningScope(entries, recipes, 0))).toEqual({
      kind: "search_budget_exceeded",
      exploredNodes: 0,
      plannerVersion: "lodya-exact-v1",
    });
    expect(planner.plan(createPlanningScope(entries, recipes, 2))).toEqual({
      kind: "search_budget_exceeded",
      exploredNodes: 2,
      plannerVersion: "lodya-exact-v1",
    });
    const exact = planner.plan(createPlanningScope(entries, recipes, 6));
    expect(exact.kind).toBe("success");
    expect(exact.exploredNodes).toBe(6);
    const short = planner.plan(createPlanningScope(entries, recipes, 5));
    expect(short).toEqual({
      kind: "search_budget_exceeded",
      exploredNodes: 5,
      plannerVersion: "lodya-exact-v1",
    });
    expect("kitchenDayPlan" in short).toBe(false);
    expect("dailyDishCount" in short).toBe(false);
  });

  it("proves infeasibility only after considering every static optional attempt", () => {
    const only = createPlanningRecipe(1);
    const entry = createPlanningEntry(1, createTemplateDay({ BREAKFAST: 2 }));
    const planner = createExactKitchenDayPlanner();
    expect(planner.plan(createPlanningScope([entry], [only], 1))).toEqual({
      kind: "search_budget_exceeded",
      exploredNodes: 1,
      plannerVersion: "lodya-exact-v1",
    });
    expect(planner.plan(createPlanningScope([entry], [only], 2))).toEqual({
      kind: "infeasible",
      exploredNodes: 2,
      plannerVersion: "lodya-exact-v1",
    });
  });

  it("pre-eliminates Meal Type, Customer, and prior-day conflicts from node counts", () => {
    const forbidden = createPlanningRecipe(1, ["BREAKFAST"], {
      customerConstraintTags: ["NO_NUTS"],
    });
    const repeated = createPlanningRecipe(2, ["BREAKFAST"], { betweenDayTags: ["RED"] });
    const allowed = createPlanningRecipe(3, ["BREAKFAST"]);
    const baseEntry = createPlanningEntry(1, createTemplateDay(), {
      customer: createPlanningCustomer(1, ["NO_NUTS"]),
    });
    const prior = createPriorCustomerMenu(baseEntry, [repeated], {
      BREAKFAST: [repeated.id],
    });
    const entry = { ...baseEntry, priorCustomerMenu: prior };
    const result = createExactKitchenDayPlanner().plan(
      createPlanningScope([entry], [forbidden, repeated, allowed], 1),
    );
    expect(result.kind).toBe("success");
    if (result.kind !== "success") return;
    expect(result.exploredNodes).toBe(1);
    expect(result.kitchenDayPlan.customerMenus[0]?.plannedMeals[0]?.recipeIds).toEqual([
      allowed.id,
    ]);
  });

  it("enforces Within-Meal Tags and per-Customer Recipe uniqueness during search", () => {
    const shared = createPlanningRecipe(1, ["BREAKFAST", "LUNCH"], {
      withinMealTags: ["SMOOTH"],
    });
    const sameTag = createPlanningRecipe(2, ["BREAKFAST"], {
      withinMealTags: ["SMOOTH"],
    });
    const different = createPlanningRecipe(3, ["BREAKFAST"], {
      withinMealTags: ["CRISP"],
    });
    const lunch = createPlanningRecipe(4, ["LUNCH"]);
    const entry = createPlanningEntry(1, createTemplateDay({ BREAKFAST: 2, LUNCH: 1 }));
    const result = createExactKitchenDayPlanner().plan(
      createPlanningScope([entry], [shared, sameTag, different, lunch]),
    );
    expect(result.kind).toBe("success");
    if (result.kind !== "success") return;
    const menu = result.kitchenDayPlan.customerMenus[0];
    expect(menu?.plannedMeals[0]?.recipeIds).toEqual([shared.id, different.id]);
    expect(menu?.plannedMeals[1]?.recipeIds).toEqual([lunch.id]);
    expect(new Set(menu?.plannedMeals.flatMap(({ recipeIds }) => recipeIds)).size).toBe(3);
  });

  it("completes a deterministic 20-Subscription shared-dish case", () => {
    const recipes = [createPlanningRecipe(1), createPlanningRecipe(2)];
    const entries = Array.from({ length: 20 }, (_, index) => createPlanningEntry(index + 1));
    const result = createExactKitchenDayPlanner().plan(
      createPlanningScope(entries, recipes, 1_000),
    );
    expect(result.kind).toBe("success");
    if (result.kind !== "success") return;
    expect(result.kitchenDayPlan.customerMenus).toHaveLength(20);
    expect(result.dailyDishCount).toBe(1);
    expect(result.exploredNodes).toBe(78);
    expect(
      result.kitchenDayPlan.customerMenus.every(
        (menu) => menu.plannedMeals[0]?.recipeIds[0] === recipes[0]?.id,
      ),
    ).toBe(true);
  });
});
