import { describe, expect, it, vi } from "vitest";

import type { CustomerMenu } from "@lodya/domain";

import type { ActiveSubscriptionQuery } from "./active-subscriptions.js";
import { createPlanningScopeBuilder } from "./planning-scope-builder.js";
import {
  createPlanningEntry,
  createPlanningRecipe,
  createPriorCustomerMenu,
  createTemplateDay,
  uuid,
} from "./planning-test-fixtures.js";
import type { PriorCustomerMenuReader } from "./prior-customer-menu-reader.js";
import type { RecipeRepository } from "./recipe-repository.js";

function activeEntry(index: number, templateDay = createTemplateDay()) {
  const { priorCustomerMenu: _priorCustomerMenu, ...entry } = createPlanningEntry(
    index,
    templateDay,
  );
  return entry;
}

function ports(options = {}) {
  const recipeA = createPlanningRecipe(1);
  const recipeB = createPlanningRecipe(2);
  const query: ActiveSubscriptionQuery = {
    loadActiveSubscriptions: vi.fn(async () => ({
      kind: "success" as const,
      entries: [activeEntry(1)],
    })),
  };
  const recipes: RecipeRepository = {
    list: vi.fn(async () => [recipeB, recipeA]),
    find: vi.fn(async () => null),
    insert: vi.fn(async () => ({ kind: "inserted" as const })),
    replace: vi.fn(async () => ({ kind: "replaced" as const })),
  };
  const history: PriorCustomerMenuReader = {
    findCustomerMenu: vi.fn(async () => null),
  };
  return Object.assign({ query, recipes, history, recipeA, recipeB }, options);
}

const input = {
  serviceDate: "2026-03-02",
  plannerVersion: "lodya-exact-v1",
  searchBudget: { maximumExploredNodes: 20 },
};

describe("Planning Scope Builder", () => {
  it("validates Service Date, Search Budget, and Planner version before reads", async () => {
    for (const invalidInput of [
      { ...input, serviceDate: "bad" },
      { ...input, searchBudget: { maximumExploredNodes: -1 } },
      { ...input, plannerVersion: "future" },
    ]) {
      const { query, recipes, history } = ports();
      const result = await createPlanningScopeBuilder(query, recipes, history).buildPlanningScope(
        invalidInput,
      );
      expect(result.kind).toBe("validation");
      expect(query.loadActiveSubscriptions).not.toHaveBeenCalled();
      expect(recipes.list).not.toHaveBeenCalled();
      expect(history.findCustomerMenu).not.toHaveBeenCalled();
    }
  });

  it("propagates the first Active Subscription missing reference before catalog reads", async () => {
    const entry = activeEntry(1);
    for (const missing of [
      { kind: "customer_not_found" as const, customerId: entry.customer.id },
      {
        kind: "plan_template_not_found" as const,
        planTemplateId: entry.subscription.planTemplateId,
      },
    ]) {
      const { query, recipes, history } = ports();
      vi.mocked(query.loadActiveSubscriptions).mockResolvedValue(missing);
      expect(
        await createPlanningScopeBuilder(query, recipes, history).buildPlanningScope(input),
      ).toEqual(missing);
      expect(recipes.list).not.toHaveBeenCalled();
      expect(history.findCustomerMenu).not.toHaveBeenCalled();
    }
  });

  it("loads the catalog once, rejects duplicates, and sorts canonical Recipes", async () => {
    const values = ports();
    const duplicate = { ...values.recipeB, name: "Duplicate stored row" };
    vi.mocked(values.recipes.list).mockResolvedValue([values.recipeB, values.recipeA, duplicate]);
    const duplicateResult = await createPlanningScopeBuilder(
      values.query,
      values.recipes,
      values.history,
    ).buildPlanningScope(input);
    expect(duplicateResult).toEqual({
      kind: "validation",
      issues: [
        {
          path: "/recipes/2/id",
          code: "duplicate",
          message: "Planning Scope Recipes must use ascending unique identifiers.",
        },
      ],
    });
    expect(values.recipes.list).toHaveBeenCalledOnce();
    expect(values.history.findCustomerMenu).not.toHaveBeenCalled();

    vi.mocked(values.recipes.list).mockResolvedValue([values.recipeB, values.recipeA]);
    const success = await createPlanningScopeBuilder(
      values.query,
      values.recipes,
      values.history,
    ).buildPlanningScope(input);
    expect(success.kind).toBe("success");
    if (success.kind === "success") {
      expect(success.planningScope.recipes.map(({ id }) => id)).toEqual([
        values.recipeA.id,
        values.recipeB.id,
      ]);
    }
  });

  it("sorts entries, then resolves Fixed Recipes in Meal Type and declaration order", async () => {
    const values = ports();
    const missing = uuid(99) as typeof values.recipeA.id;
    const later = activeEntry(2);
    const earlier = activeEntry(
      1,
      createTemplateDay({ BREAKFAST: 2 }, { BREAKFAST: [values.recipeA.id, missing] }),
    );
    vi.mocked(values.query.loadActiveSubscriptions).mockResolvedValue({
      kind: "success",
      entries: [later, earlier],
    });
    expect(
      await createPlanningScopeBuilder(
        values.query,
        values.recipes,
        values.history,
      ).buildPlanningScope(input),
    ).toEqual({
      kind: "recipe_not_found",
      recipeId: missing,
      path: "/entries/0/template_day/meal_requirements/0/fixed_recipe_ids/1",
    });
    expect(values.history.findCustomerMenu).not.toHaveBeenCalled();
  });

  it("loads exact previous-day history in Subscription order and preserves misses", async () => {
    const values = ports();
    const entryA = activeEntry(1);
    const entryB = activeEntry(2);
    vi.mocked(values.query.loadActiveSubscriptions).mockResolvedValue({
      kind: "success",
      entries: [entryB, entryA],
    });
    const validPrior = createPriorCustomerMenu(createPlanningEntry(1), [values.recipeA], {
      BREAKFAST: [values.recipeA.id],
    });
    vi.mocked(values.history.findCustomerMenu)
      .mockResolvedValueOnce(validPrior)
      .mockResolvedValueOnce(null);
    const result = await createPlanningScopeBuilder(
      values.query,
      values.recipes,
      values.history,
    ).buildPlanningScope(input);
    expect(result.kind).toBe("success");
    if (result.kind !== "success") return;
    expect(result.planningScope.entries.map(({ subscription }) => subscription.id)).toEqual([
      entryA.subscription.id,
      entryB.subscription.id,
    ]);
    expect(result.planningScope.entries[0]?.priorCustomerMenu).toEqual(validPrior);
    expect(result.planningScope.entries[1]?.priorCustomerMenu).toBeNull();
    expect(values.history.findCustomerMenu).toHaveBeenNthCalledWith(
      1,
      entryA.customer.id,
      "2026-03-01",
    );
    expect(values.history.findCustomerMenu).toHaveBeenNthCalledWith(
      2,
      entryB.customer.id,
      "2026-03-01",
    );
  });

  it("returns invalid prior-menu diagnostics without invoking a Planner", async () => {
    const values = ports();
    const invalidPrior = {
      ...createPriorCustomerMenu(createPlanningEntry(1), [values.recipeA], {
        BREAKFAST: [values.recipeA.id],
      }),
      serviceDate: "2026-02-28",
    };
    vi.mocked(values.history.findCustomerMenu).mockResolvedValue(invalidPrior as CustomerMenu);
    const result = await createPlanningScopeBuilder(
      values.query,
      values.recipes,
      values.history,
    ).buildPlanningScope(input);
    expect(result.kind).toBe("prior_customer_menu_invalid");
    if (result.kind === "prior_customer_menu_invalid") {
      expect(result.customerId).toBe(activeEntry(1).customer.id);
      expect(result.serviceDate).toBe("2026-03-01");
      expect(result.issues[0]?.path).toBe("/service_date");
    }
  });

  it("does not ask for history before the earliest supported date", async () => {
    const values = ports();
    const result = await createPlanningScopeBuilder(
      values.query,
      values.recipes,
      values.history,
    ).buildPlanningScope({ ...input, serviceDate: "0001-01-01" });
    expect(result.kind).toBe("success");
    expect(values.history.findCustomerMenu).not.toHaveBeenCalled();
  });

  it("keeps repository and history infrastructure failures exceptional", async () => {
    const activeFailure = ports();
    vi.mocked(activeFailure.query.loadActiveSubscriptions).mockRejectedValue(new Error("active"));
    await expect(
      createPlanningScopeBuilder(
        activeFailure.query,
        activeFailure.recipes,
        activeFailure.history,
      ).buildPlanningScope(input),
    ).rejects.toThrow("active");

    const catalogFailure = ports();
    vi.mocked(catalogFailure.recipes.list).mockRejectedValue(new Error("catalog"));
    await expect(
      createPlanningScopeBuilder(
        catalogFailure.query,
        catalogFailure.recipes,
        catalogFailure.history,
      ).buildPlanningScope(input),
    ).rejects.toThrow("catalog");

    const historyFailure = ports();
    vi.mocked(historyFailure.history.findCustomerMenu).mockRejectedValue(new Error("history"));
    await expect(
      createPlanningScopeBuilder(
        historyFailure.query,
        historyFailure.recipes,
        historyFailure.history,
      ).buildPlanningScope(input),
    ).rejects.toThrow("history");
  });
});
