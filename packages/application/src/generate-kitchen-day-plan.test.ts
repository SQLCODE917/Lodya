import { describe, expect, it, vi } from "vitest";

import { createGenerateKitchenDayPlanUseCase } from "./generate-kitchen-day-plan.js";
import type { KitchenDayPlanner, KitchenDayPlanningResult } from "./kitchen-day-planner.js";
import {
  createPlanningEntry,
  createPlanningRecipe,
  createPlanningScope,
} from "./planning-test-fixtures.js";
import type { PlanningScopeBuildResult, PlanningScopeBuilder } from "./planning-scope-builder.js";

const scope = createPlanningScope([createPlanningEntry(1)], [createPlanningRecipe(1)]);
const scopeEntry = scope.entries[0];
const scopeRecipe = scope.recipes[0];
if (scopeEntry === undefined || scopeRecipe === undefined) throw new Error("invalid test scope");
const input = {
  serviceDate: "2026-03-02",
  searchBudget: { maximumExploredNodes: 10 },
};

function useCase(buildResult: PlanningScopeBuildResult, planResult: KitchenDayPlanningResult) {
  const builder: PlanningScopeBuilder = {
    buildPlanningScope: vi.fn(async () => buildResult),
  };
  const planner: KitchenDayPlanner = {
    plannerVersion: "lodya-exact-v1",
    plan: vi.fn(() => planResult),
  };
  return {
    builder,
    planner,
    generation: createGenerateKitchenDayPlanUseCase(builder, planner),
  };
}

describe("Generate Kitchen Day Plan use case", () => {
  it.each([
    { kind: "infeasible" as const, exploredNodes: 4, plannerVersion: "lodya-exact-v1" },
    {
      kind: "search_budget_exceeded" as const,
      exploredNodes: 5,
      plannerVersion: "lodya-exact-v1",
    },
  ])("preserves the Planner $kind result after exactly one coordinated call", async (result) => {
    const values = useCase({ kind: "success", planningScope: scope }, result);
    expect(await values.generation.generateKitchenDayPlan(input)).toBe(result);
    expect(values.builder.buildPlanningScope).toHaveBeenCalledOnce();
    expect(values.builder.buildPlanningScope).toHaveBeenCalledWith({
      ...input,
      plannerVersion: "lodya-exact-v1",
    });
    expect(values.planner.plan).toHaveBeenCalledOnce();
    expect(values.planner.plan).toHaveBeenCalledWith(scope);
  });

  it("preserves a complete success result without copying it", async () => {
    const result = {
      kind: "success" as const,
      kitchenDayPlan: { serviceDate: scope.serviceDate, customerMenus: [] },
      dailyDishCount: 0,
      exploredNodes: 0,
      plannerVersion: "lodya-exact-v1",
    };
    const values = useCase({ kind: "success", planningScope: scope }, result);
    expect(await values.generation.generateKitchenDayPlan(input)).toBe(result);
  });

  it.each([
    {
      kind: "validation" as const,
      issues: [{ path: "/service_date", code: "invalid_service_date" as const, message: "bad" }],
    },
    { kind: "customer_not_found" as const, customerId: scopeEntry.customer.id },
    {
      kind: "plan_template_not_found" as const,
      planTemplateId: scopeEntry.subscription.planTemplateId,
    },
    {
      kind: "recipe_not_found" as const,
      recipeId: scopeRecipe.id,
      path: "/entries/0/template_day/meal_requirements/0/fixed_recipe_ids/0",
    },
    {
      kind: "prior_customer_menu_invalid" as const,
      customerId: scopeEntry.customer.id,
      serviceDate: scopeEntry.subscription.startDate,
      issues: [],
    },
  ])("does not invoke the Planner for $kind", async (buildResult) => {
    const values = useCase(buildResult, {
      kind: "infeasible",
      exploredNodes: 0,
      plannerVersion: "lodya-exact-v1",
    });
    expect(await values.generation.generateKitchenDayPlan(input)).toBe(buildResult);
    expect(values.planner.plan).not.toHaveBeenCalled();
  });

  it("keeps Scope Builder and Planner failures exceptional", async () => {
    const values = useCase(
      { kind: "success", planningScope: scope },
      { kind: "infeasible", exploredNodes: 0, plannerVersion: "lodya-exact-v1" },
    );
    vi.mocked(values.builder.buildPlanningScope).mockRejectedValueOnce(new Error("read failed"));
    await expect(values.generation.generateKitchenDayPlan(input)).rejects.toThrow("read failed");
    vi.mocked(values.planner.plan).mockImplementationOnce(() => {
      throw new Error("planner failed");
    });
    await expect(values.generation.generateKitchenDayPlan(input)).rejects.toThrow("planner failed");
  });
});
