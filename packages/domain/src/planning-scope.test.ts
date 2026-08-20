import { describe, expect, it } from "vitest";

import { validateCustomer } from "./customer.js";
import {
  EXACT_PLANNER_VERSION,
  type PlanningScopeCandidate,
  validatePlanningScope,
  validateSearchBudget,
} from "./kitchen-day-planning.js";
import { validatePlanTemplate } from "./plan-template.js";
import { MEAL_TYPES, validateRecipe } from "./recipe.js";
import type { ServiceDate } from "./subscription.js";
import { previousServiceDate, validateSubscription } from "./subscription.js";

const ID = {
  recipeA: "11111111-1111-4111-8111-111111111111",
  recipeB: "22222222-2222-4222-8222-222222222222",
  customerA: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  customerB: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
  template: "55555555-5555-4555-8555-555555555555",
  subscriptionA: "66666666-6666-4666-8666-666666666666",
  subscriptionB: "77777777-7777-4777-8777-777777777777",
} as const;

function validRecords() {
  const recipeResults = [ID.recipeA, ID.recipeB].map((id) =>
    validateRecipe({
      id,
      name: id,
      mealTypes: ["BREAKFAST"],
      customerConstraintTags: [],
      withinMealTags: [],
      betweenDayTags: [],
    }),
  );
  const customers = (
    [
      [ID.customerA, "Ada"],
      [ID.customerB, "Bea"],
    ] as const
  ).map(([id, displayName]) => validateCustomer({ id, displayName, constraints: [] }));
  const template = validatePlanTemplate({
    id: ID.template,
    name: "Daily",
    templateDays: [
      {
        mealRequirements: MEAL_TYPES.map((mealType) => ({
          mealType,
          requiredRecipeCount: mealType === "BREAKFAST" ? 1 : 0,
          fixedRecipeIds: [],
        })),
      },
    ],
  });
  const subscriptions = (
    [
      [ID.subscriptionA, ID.customerA],
      [ID.subscriptionB, ID.customerB],
    ] as const
  ).map(([id, customerId]) =>
    validateSubscription({
      id,
      customerId,
      planTemplateId: ID.template,
      startDate: "2026-03-01",
      endDate: "2026-03-03",
    }),
  );
  if (
    recipeResults.some(({ kind }) => kind === "invalid") ||
    customers.some(({ kind }) => kind === "invalid") ||
    template.kind === "invalid" ||
    subscriptions.some(({ kind }) => kind === "invalid")
  ) {
    throw new Error("invalid test fixture");
  }
  return {
    recipes: recipeResults.map((result) => {
      if (result.kind === "invalid") throw new Error("invalid Recipe fixture");
      return result.recipe;
    }),
    customers: customers.map((result) => {
      if (result.kind === "invalid") throw new Error("invalid Customer fixture");
      return result.customer;
    }),
    template: template.planTemplate,
    subscriptions: subscriptions.map((result) => {
      if (result.kind === "invalid") throw new Error("invalid Subscription fixture");
      return result.subscription;
    }),
  };
}

function at<T>(values: readonly T[], index: number): T {
  const value = values[index];
  if (value === undefined) throw new Error(`missing test fixture index ${index}`);
  return value;
}

function candidate(): PlanningScopeCandidate {
  const records = validRecords();
  return {
    serviceDate: "2026-03-02",
    entries: records.subscriptions.map((subscription, index) => ({
      subscription,
      customer: at(records.customers, index),
      templateDayPosition: 0,
      templateDay: at(records.template.templateDays, 0),
      priorCustomerMenu: null,
    })),
    recipes: records.recipes,
    plannerVersion: EXACT_PLANNER_VERSION,
    searchBudget: { maximumExploredNodes: 10 },
  };
}

describe("Search Budget and calendar helpers", () => {
  it.each([0, 1, Number.MAX_SAFE_INTEGER])("accepts %s explored nodes", (value) => {
    const result = validateSearchBudget({ maximumExploredNodes: value });
    expect(result).toEqual({ kind: "valid", searchBudget: { maximumExploredNodes: value } });
    expect(Object.isFrozen(result)).toBe(true);
  });

  it.each([-1, 0.5, Number.NaN, Number.POSITIVE_INFINITY, Number.MAX_SAFE_INTEGER + 1])(
    "rejects the invalid budget %s",
    (value) => {
      expect(validateSearchBudget({ maximumExploredNodes: value })).toEqual({
        kind: "invalid",
        issues: [
          {
            path: "/search_budget/maximum_explored_nodes",
            code: "invalid_search_budget",
            message: "The Search Budget must be a non-negative safe integer.",
          },
        ],
      });
    },
  );

  it("crosses month, year, leap-day, and lower-bound dates", () => {
    expect(previousServiceDate("2026-03-01" as ServiceDate)).toBe("2026-02-28");
    expect(previousServiceDate("2024-03-01" as ServiceDate)).toBe("2024-02-29");
    expect(previousServiceDate("2026-01-01" as ServiceDate)).toBe("2025-12-31");
    expect(previousServiceDate("0001-01-01" as ServiceDate)).toBeNull();
  });
});

describe("Planning Scope validation", () => {
  it("accepts canonical records and deeply freezes the aggregate", () => {
    const result = validatePlanningScope(candidate());
    expect(result.kind).toBe("valid");
    if (result.kind !== "valid") return;
    expect(result.planningScope.entries.map(({ subscription }) => subscription.id)).toEqual([
      ID.subscriptionA,
      ID.subscriptionB,
    ]);
    expect(Object.isFrozen(result.planningScope)).toBe(true);
    expect(Object.isFrozen(result.planningScope.entries)).toBe(true);
    expect(Object.isFrozen(result.planningScope.entries[0])).toBe(true);
    expect(Object.isFrozen(result.planningScope.recipes)).toBe(true);
  });

  it("reports date, budget, version, Recipe order, and duplicate Recipe issues deterministically", () => {
    const value = candidate();
    const result = validatePlanningScope({
      ...value,
      serviceDate: "2026-02-30",
      plannerVersion: "other",
      searchBudget: { maximumExploredNodes: -1 },
      recipes: [at(value.recipes, 1), at(value.recipes, 0), at(value.recipes, 0)],
    });
    expect(result.kind).toBe("invalid");
    if (result.kind !== "invalid") return;
    expect(result.issues.slice(0, 5).map(({ path, code }) => [path, code])).toEqual([
      ["/service_date", "invalid_service_date"],
      ["/search_budget/maximum_explored_nodes", "invalid_search_budget"],
      ["/planner_version", "unsupported_planner_version"],
      ["/recipes/1/id", "out_of_order"],
      ["/recipes/2/id", "duplicate"],
    ]);
  });

  it("rejects out-of-order entries, mismatched Customers, and invalid positions", () => {
    const value = candidate();
    const result = validatePlanningScope({
      ...value,
      entries: [
        {
          ...at(value.entries, 1),
          templateDayPosition: -1,
          customer: at(value.entries, 0).customer,
        },
        at(value.entries, 0),
      ],
    });
    expect(result.kind).toBe("invalid");
    if (result.kind !== "invalid") return;
    expect(result.issues.map(({ code }) => code)).toEqual([
      "invalid_template_day_position",
      "reference_mismatch",
      "out_of_order",
    ]);
  });

  it("rejects a Fixed Recipe absent from the canonical catalog at its exact path", () => {
    const value = candidate();
    const missing = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
    const result = validatePlanningScope({
      ...value,
      entries: [
        {
          ...at(value.entries, 0),
          templateDay: {
            mealRequirements: at(value.entries, 0).templateDay.mealRequirements.map(
              (requirement) =>
                requirement.mealType === "BREAKFAST"
                  ? {
                      ...requirement,
                      fixedRecipeIds: [missing as (typeof requirement.fixedRecipeIds)[number]],
                    }
                  : requirement,
            ),
          },
        },
        at(value.entries, 1),
      ],
    });
    expect(result.kind).toBe("invalid");
    if (result.kind !== "invalid") return;
    expect(result.issues).toContainEqual({
      path: "/entries/0/template_day/meal_requirements/0/fixed_recipe_ids/0",
      code: "recipe_not_found",
      message: `Recipe "${missing}" was not found in the Planning Scope.`,
    });
  });

  it("rejects malformed Template Days and invalid prior menus", () => {
    const value = candidate();
    const result = validatePlanningScope({
      ...value,
      entries: [
        {
          ...at(value.entries, 0),
          templateDay: { mealRequirements: [] },
          priorCustomerMenu: {
            serviceDate: "2026-02-28",
            subscriptionId: ID.subscriptionA,
            customerId: ID.customerB,
            plannedMeals: [],
          },
        },
        at(value.entries, 1),
      ],
    });
    expect(result.kind).toBe("invalid");
    if (result.kind !== "invalid") return;
    expect(result.issues.map(({ path }) => path)).toEqual([
      "/entries/0/template_day/meal_requirements",
      "/entries/0/prior_customer_menu/service_date",
      "/entries/0/prior_customer_menu/customer_id",
      "/entries/0/prior_customer_menu/planned_meals",
    ]);
  });

  it("rejects history on the first supported Service Date", () => {
    const value = candidate();
    const prior = {
      serviceDate: "0001-01-01",
      subscriptionId: ID.subscriptionA,
      customerId: ID.customerA,
      plannedMeals: MEAL_TYPES.map((mealType) => ({ mealType, recipeIds: [] })),
    };
    const result = validatePlanningScope({
      ...value,
      serviceDate: "0001-01-01",
      entries: [{ ...at(value.entries, 0), priorCustomerMenu: prior }],
    });
    expect(result.kind).toBe("invalid");
    if (result.kind === "invalid") {
      expect(result.issues.at(-1)?.message).toContain("cannot have a prior Customer Menu");
    }
  });
});
