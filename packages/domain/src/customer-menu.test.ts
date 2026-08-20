import { describe, expect, it } from "vitest";

import type { Customer } from "./customer.js";
import type { CustomerMenuCandidate, PlanningScope } from "./kitchen-day-planning.js";
import {
  countDailyDishes,
  validateCustomerMenu,
  validateKitchenDayPlan,
  validatePlanningScope,
  validatePriorCustomerMenu,
} from "./kitchen-day-planning.js";
import type { PlanTemplate } from "./plan-template.js";
import type { Recipe } from "./recipe.js";
import type { Subscription } from "./subscription.js";
import { validateCustomer } from "./customer.js";
import { validatePlanTemplate } from "./plan-template.js";
import { MEAL_TYPES, validateRecipe } from "./recipe.js";
import { validateSubscription } from "./subscription.js";

const IDS = {
  breakfast: "11111111-1111-4111-8111-111111111111",
  secondBreakfast: "22222222-2222-4222-8222-222222222222",
  lunch: "33333333-3333-4333-8333-333333333333",
  customer: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  otherCustomer: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
  template: "55555555-5555-4555-8555-555555555555",
  subscription: "66666666-6666-4666-8666-666666666666",
  otherSubscription: "77777777-7777-4777-8777-777777777777",
} as const;

function recipe(
  id: string,
  mealTypes: readonly string[],
  overrides: Partial<{
    customerConstraintTags: readonly string[];
    withinMealTags: readonly string[];
    betweenDayTags: readonly string[];
  }> = {},
): Recipe {
  const result = validateRecipe({
    id,
    name: `Recipe ${id[0]}`,
    mealTypes,
    customerConstraintTags: overrides.customerConstraintTags ?? [],
    withinMealTags: overrides.withinMealTags ?? [],
    betweenDayTags: overrides.betweenDayTags ?? [],
  });
  if (result.kind === "invalid") throw new Error(JSON.stringify(result.issues));
  return result.recipe;
}

function customer(constraints: readonly string[] = []): Customer {
  const result = validateCustomer({
    id: IDS.customer,
    displayName: "Ada",
    constraints: constraints.map((constraintTag) => ({ constraintTag })),
  });
  if (result.kind === "invalid") throw new Error(JSON.stringify(result.issues));
  return result.customer;
}

function planTemplate(breakfastCount = 1, fixedRecipeIds: readonly string[] = []): PlanTemplate {
  const result = validatePlanTemplate({
    id: IDS.template,
    name: "Daily",
    templateDays: [
      {
        mealRequirements: MEAL_TYPES.map((mealType) => ({
          mealType,
          requiredRecipeCount: mealType === "BREAKFAST" ? breakfastCount : 0,
          fixedRecipeIds: mealType === "BREAKFAST" ? fixedRecipeIds : [],
        })),
      },
    ],
  });
  if (result.kind === "invalid") throw new Error(JSON.stringify(result.issues));
  return result.planTemplate;
}

function subscription(id = IDS.subscription, customerId = IDS.customer): Subscription {
  const result = validateSubscription({
    id,
    customerId,
    planTemplateId: IDS.template,
    startDate: "2026-03-01",
    endDate: "2026-03-03",
  });
  if (result.kind === "invalid") throw new Error(JSON.stringify(result.issues));
  return result.subscription;
}

function menu(breakfastRecipeIds: readonly string[] = [IDS.breakfast]): CustomerMenuCandidate {
  return {
    serviceDate: "2026-03-02",
    subscriptionId: IDS.subscription,
    customerId: IDS.customer,
    plannedMeals: MEAL_TYPES.map((mealType) => ({
      mealType,
      recipeIds: mealType === "BREAKFAST" ? breakfastRecipeIds : [],
    })),
  };
}

function at<T>(values: readonly T[], index: number): T {
  const value = values[index];
  if (value === undefined) throw new Error(`missing test fixture index ${index}`);
  return value;
}

function validContext(overrides = {}) {
  return {
    customer: customer(),
    templateDay: at(planTemplate().templateDays, 0),
    recipes: [
      recipe(IDS.breakfast, ["BREAKFAST"]),
      recipe(IDS.secondBreakfast, ["BREAKFAST"]),
      recipe(IDS.lunch, ["LUNCH"]),
    ],
    priorCustomerMenu: null,
    ...overrides,
  };
}

function codes(result: ReturnType<typeof validateCustomerMenu>) {
  return result.kind === "invalid" ? result.issues.map(({ code }) => code) : [];
}

describe("Customer Menu Domain rules", () => {
  it("accepts, orders, and deeply freezes a complete five-Meal menu", () => {
    const result = validateCustomerMenu(menu(), validContext());
    expect(result.kind).toBe("valid");
    if (result.kind !== "valid") return;
    expect(result.customerMenu.plannedMeals.map(({ mealType }) => mealType)).toEqual(MEAL_TYPES);
    expect(Object.isFrozen(result)).toBe(true);
    expect(Object.isFrozen(result.customerMenu)).toBe(true);
    expect(Object.isFrozen(result.customerMenu.plannedMeals)).toBe(true);
    expect(Object.isFrozen(result.customerMenu.plannedMeals[0]?.recipeIds)).toBe(true);
  });

  it("reports structural issues in stable boundary order", () => {
    const malformed = {
      ...menu([IDS.secondBreakfast, IDS.breakfast, IDS.breakfast, "bad-id"]),
      serviceDate: "2026-02-30",
      subscriptionId: "bad-id",
      customerId: IDS.otherCustomer,
      plannedMeals: [
        {
          mealType: "LUNCH",
          recipeIds: [IDS.secondBreakfast, IDS.breakfast, IDS.breakfast, "bad-id"],
        },
      ],
    };
    const result = validateCustomerMenu(malformed, validContext());
    expect(result.kind).toBe("invalid");
    if (result.kind !== "invalid") return;
    expect(result.issues.map(({ path, code }) => [path, code])).toEqual([
      ["/service_date", "invalid_service_date"],
      ["/subscription_id", "invalid_subscription_id"],
      ["/customer_id", "reference_mismatch"],
      ["/planned_meals", "required"],
      ["/planned_meals/0/meal_type", "invalid_meal_type"],
      ["/planned_meals/0/recipe_ids/1", "out_of_order"],
      ["/planned_meals/0/recipe_ids/2", "duplicate"],
      ["/planned_meals/0/recipe_ids/2", "duplicate"],
      ["/planned_meals/0/recipe_ids/3", "invalid_recipe_id"],
    ]);
    expect(Object.isFrozen(result.issues)).toBe(true);
  });

  it("rejects underfilled, overfilled, and missing Fixed Recipes", () => {
    expect(codes(validateCustomerMenu(menu([]), validContext()))).toContain(
      "incorrect_recipe_count",
    );
    expect(
      codes(
        validateCustomerMenu(
          menu([IDS.breakfast, IDS.secondBreakfast]),
          validContext({ templateDay: at(planTemplate(1).templateDays, 0) }),
        ),
      ),
    ).toContain("incorrect_recipe_count");
    expect(
      codes(
        validateCustomerMenu(
          menu([IDS.secondBreakfast]),
          validContext({
            templateDay: at(planTemplate(1, [IDS.breakfast]).templateDays, 0),
          }),
        ),
      ),
    ).toContain("fixed_recipe_missing");
  });

  it("rejects Meal Type, Customer Constraint, and Within-Meal Tag conflicts", () => {
    expect(
      codes(
        validateCustomerMenu(
          menu([IDS.lunch]),
          validContext({ templateDay: at(planTemplate().templateDays, 0) }),
        ),
      ),
    ).toContain("meal_type_incompatible");

    const constrainedRecipe = recipe(IDS.breakfast, ["BREAKFAST"], {
      customerConstraintTags: ["NO_NUTS"],
    });
    expect(
      codes(
        validateCustomerMenu(
          menu(),
          validContext({ customer: customer(["NO_NUTS"]), recipes: [constrainedRecipe] }),
        ),
      ),
    ).toContain("customer_constraint_conflict");

    const smoothA = recipe(IDS.breakfast, ["BREAKFAST"], { withinMealTags: ["SMOOTH"] });
    const smoothB = recipe(IDS.secondBreakfast, ["BREAKFAST"], {
      withinMealTags: ["SMOOTH"],
    });
    expect(
      codes(
        validateCustomerMenu(
          menu([IDS.breakfast, IDS.secondBreakfast]),
          validContext({
            templateDay: at(planTemplate(2).templateDays, 0),
            recipes: [smoothA, smoothB],
          }),
        ),
      ),
    ).toContain("within_meal_tag_conflict");
  });

  it("compares Between-Day Tags only within the matching previous-day Meal Type", () => {
    const red = recipe(IDS.breakfast, ["BREAKFAST"], { betweenDayTags: ["RED"] });
    const prior = validateCustomerMenu(menu(), {
      ...validContext({ recipes: [red] }),
      templateDay: at(planTemplate().templateDays, 0),
    });
    if (prior.kind !== "valid") throw new Error(JSON.stringify(prior));
    expect(
      codes(
        validateCustomerMenu(menu(), {
          ...validContext({ recipes: [red] }),
          priorCustomerMenu: prior.customerMenu,
        }),
      ),
    ).toContain("between_day_tag_conflict");

    const priorInLunch = {
      ...prior.customerMenu,
      plannedMeals: prior.customerMenu.plannedMeals.map((meal) => ({
        ...meal,
        recipeIds: meal.mealType === "BREAKFAST" ? [] : meal.mealType === "LUNCH" ? [red.id] : [],
      })),
    };
    expect(
      validateCustomerMenu(menu(), {
        ...validContext({ recipes: [red] }),
        priorCustomerMenu: priorInLunch,
      }).kind,
    ).toBe("valid");
  });

  it("rejects incompatible, constrained, and colliding Recipes in stored prior menus", () => {
    const incompatible = recipe(IDS.breakfast, ["LUNCH"], {
      customerConstraintTags: ["NO_NUTS"],
      withinMealTags: ["SMOOTH"],
    });
    const colliding = recipe(IDS.secondBreakfast, ["BREAKFAST"], {
      withinMealTags: ["SMOOTH"],
    });
    const result = validatePriorCustomerMenu(
      {
        ...menu([incompatible.id, colliding.id]),
        serviceDate: "2026-03-01",
      },
      {
        customer: customer(["NO_NUTS"]),
        serviceDate: subscription().startDate,
        recipes: [incompatible, colliding],
      },
    );
    expect(codes(result)).toEqual([
      "meal_type_incompatible",
      "customer_constraint_conflict",
      "within_meal_tag_conflict",
    ]);
  });

  it("rejects malformed Customer and missing Recipe references in prior menus", () => {
    const context = {
      customer: customer(),
      serviceDate: subscription().startDate,
      recipes: [recipe(IDS.breakfast, ["BREAKFAST"])],
    };
    expect(
      codes(
        validatePriorCustomerMenu(
          { ...menu(), serviceDate: "2026-03-01", customerId: "bad-id" },
          context,
        ),
      ),
    ).toContain("invalid_customer_id");
    expect(
      codes(
        validatePriorCustomerMenu({ ...menu([IDS.lunch]), serviceDate: "2026-03-01" }, context),
      ),
    ).toContain("recipe_not_found");
  });

  it("rejects one Recipe reused across Meal Types", () => {
    const shared = recipe(IDS.breakfast, ["BREAKFAST", "LUNCH"]);
    const template = planTemplate();
    const templateDay = {
      mealRequirements: at(template.templateDays, 0).mealRequirements.map((requirement) => ({
        ...requirement,
        requiredRecipeCount:
          requirement.mealType === "BREAKFAST" || requirement.mealType === "LUNCH" ? 1 : 0,
      })),
    };
    const candidate = {
      ...menu(),
      plannedMeals: menu().plannedMeals.map((meal) => ({
        ...meal,
        recipeIds: meal.mealType === "BREAKFAST" || meal.mealType === "LUNCH" ? [shared.id] : [],
      })),
    };
    expect(
      codes(
        validateCustomerMenu(candidate, {
          ...validContext({ recipes: [shared] }),
          templateDay,
        }),
      ),
    ).toContain("duplicate");
  });
});

describe("Kitchen Day Plan validation and Daily Dish Count", () => {
  function scope(): PlanningScope {
    const inputs = validContext();
    const candidate = {
      serviceDate: "2026-03-02",
      entries: [
        {
          subscription: subscription(),
          customer: inputs.customer,
          templateDayPosition: 0,
          templateDay: inputs.templateDay,
          priorCustomerMenu: null,
        },
      ],
      recipes: inputs.recipes,
      plannerVersion: "lodya-exact-v1" as const,
      searchBudget: { maximumExploredNodes: 10 },
    };
    const result = validatePlanningScope(candidate);
    if (result.kind !== "valid") throw new Error(JSON.stringify(result));
    return result.planningScope;
  }

  it("accepts a complete plan and counts each global Recipe identifier once", () => {
    const planningScope = scope();
    const first = validateKitchenDayPlan(
      { serviceDate: "2026-03-02", customerMenus: [menu()] },
      planningScope,
    );
    expect(first.kind).toBe("valid");
    if (first.kind !== "valid") return;
    const firstMenu = at(first.kitchenDayPlan.customerMenus, 0);
    const duplicatedAcrossCustomers = {
      serviceDate: first.kitchenDayPlan.serviceDate,
      customerMenus: [
        firstMenu,
        {
          ...firstMenu,
          subscriptionId:
            IDS.otherSubscription as (typeof first.kitchenDayPlan.customerMenus)[number]["subscriptionId"],
          customerId:
            IDS.otherCustomer as (typeof first.kitchenDayPlan.customerMenus)[number]["customerId"],
        },
      ],
    };
    expect(countDailyDishes(duplicatedAcrossCustomers)).toBe(1);
    expect(Object.isFrozen(first.kitchenDayPlan)).toBe(true);
  });

  it("rejects date, count, Subscription, and hard-constraint mismatches in order", () => {
    const planningScope = scope();
    const result = validateKitchenDayPlan(
      {
        serviceDate: "2026-03-03",
        customerMenus: [{ ...menu([]), subscriptionId: IDS.otherSubscription }],
      },
      planningScope,
    );
    expect(result.kind).toBe("invalid");
    if (result.kind !== "invalid") return;
    expect(result.issues.map(({ code }) => code)).toEqual([
      "reference_mismatch",
      "reference_mismatch",
    ]);
  });

  it("rejects missing and extra Customer Menus", () => {
    const planningScope = scope();
    for (const customerMenus of [[], [menu(), menu()]]) {
      const result = validateKitchenDayPlan(
        { serviceDate: "2026-03-02", customerMenus },
        planningScope,
      );
      expect(result.kind).toBe("invalid");
      if (result.kind === "invalid") expect(result.issues[0]?.code).toBe("required");
    }
  });
});
