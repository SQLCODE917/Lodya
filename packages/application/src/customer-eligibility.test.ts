import {
  type Customer,
  type CustomerId,
  type Recipe,
  type RecipeId,
  validateCustomer,
  validateRecipe,
} from "@lodya/domain";
import { describe, expect, it, vi } from "vitest";

import { createCustomerEligibilityUseCase } from "./customer-eligibility.js";
import type { CustomerRepository } from "./customer-repository.js";
import type { RecipeRepository } from "./recipe-repository.js";

const CUSTOMER = makeCustomer();
const EXCLUDED = makeRecipe("11111111-1111-4111-8111-111111111111", "Pork", ["NO_PORK"]);
const ELIGIBLE = makeRecipe("22222222-2222-4222-8222-222222222222", "Garden", ["VEGAN"]);

describe("Customer Recipe eligibility use case", () => {
  it("returns ordered eligible Recipes and exclusions", async () => {
    const useCase = makeUseCase([CUSTOMER], [EXCLUDED, ELIGIBLE]);
    expect(
      await useCase.evaluateCustomerRecipeEligibility({
        customerId: CUSTOMER.id,
        recipeIds: [EXCLUDED.id, ELIGIBLE.id],
      }),
    ).toEqual({
      kind: "success",
      eligibleRecipes: [ELIGIBLE],
      exclusions: [{ recipe: EXCLUDED, excludedConstraintTag: "NO_PORK" }],
    });
  });

  it("returns success for an empty Recipe reference list", async () => {
    expect(
      await makeUseCase([CUSTOMER], []).evaluateCustomerRecipeEligibility({
        customerId: CUSTOMER.id,
        recipeIds: [],
      }),
    ).toEqual({ kind: "success", eligibleRecipes: [], exclusions: [] });
  });

  it("returns exact input issues before any repository reads", async () => {
    const customers = new FakeCustomerRepository([CUSTOMER]);
    const recipes = new FakeRecipeRepository([EXCLUDED]);
    customers.find = vi.fn(customers.find.bind(customers));
    recipes.find = vi.fn(recipes.find.bind(recipes));
    const useCase = createCustomerEligibilityUseCase(customers, recipes);

    expect(
      await useCase.evaluateCustomerRecipeEligibility({
        customerId: "",
        recipeIds: ["bad", EXCLUDED.id, EXCLUDED.id],
      }),
    ).toEqual({
      kind: "validation",
      issues: [
        { path: "/customer_id", code: "required", message: "Enter a Customer reference." },
        {
          path: "/recipe_ids/0",
          code: "invalid_recipe_id",
          message: "Recipe references must be canonical lowercase UUID v4 values.",
        },
        {
          path: "/recipe_ids/2",
          code: "duplicate",
          message: "Recipe references must be unique.",
        },
      ],
    });
    expect(customers.find).not.toHaveBeenCalled();
    expect(recipes.find).not.toHaveBeenCalled();

    expect(
      await useCase.evaluateCustomerRecipeEligibility({ customerId: "bad", recipeIds: [] }),
    ).toEqual({
      kind: "validation",
      issues: [
        {
          path: "/customer_id",
          code: "invalid_customer_id",
          message: "Customer references must be canonical lowercase UUID v4 values.",
        },
      ],
    });
  });

  it("returns missing Customer before reading Recipes", async () => {
    const customers = new FakeCustomerRepository();
    const recipes = new FakeRecipeRepository([EXCLUDED]);
    recipes.find = vi.fn(recipes.find.bind(recipes));
    const result = await createCustomerEligibilityUseCase(
      customers,
      recipes,
    ).evaluateCustomerRecipeEligibility({
      customerId: CUSTOMER.id,
      recipeIds: [EXCLUDED.id],
    });
    expect(result).toEqual({ kind: "customer_not_found", customerId: CUSTOMER.id });
    expect(recipes.find).not.toHaveBeenCalled();
  });

  it("returns the first missing Recipe in request order", async () => {
    const missing = "33333333-3333-4333-8333-333333333333";
    const later = "44444444-4444-4444-8444-444444444444";
    expect(
      await makeUseCase([CUSTOMER], [EXCLUDED]).evaluateCustomerRecipeEligibility({
        customerId: CUSTOMER.id,
        recipeIds: [EXCLUDED.id, missing, later],
      }),
    ).toEqual({ kind: "recipe_not_found", recipeId: missing });
  });

  it("keeps repository failures exceptional", async () => {
    const failure = new Error("read failed");
    const customers = new FakeCustomerRepository([CUSTOMER]);
    customers.find = vi.fn().mockRejectedValue(failure);
    await expect(
      createCustomerEligibilityUseCase(
        customers,
        new FakeRecipeRepository(),
      ).evaluateCustomerRecipeEligibility({ customerId: CUSTOMER.id, recipeIds: [] }),
    ).rejects.toBe(failure);
  });
});

function makeUseCase(customers: readonly Customer[], recipes: readonly Recipe[]) {
  return createCustomerEligibilityUseCase(
    new FakeCustomerRepository(customers),
    new FakeRecipeRepository(recipes),
  );
}

function makeCustomer(): Customer {
  const result = validateCustomer({
    id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    displayName: "Ada",
    constraints: [{ constraintTag: "NO_PORK" }],
  });
  if (result.kind === "invalid") throw new Error("test Customer is invalid");
  return result.customer;
}

function makeRecipe(id: string, name: string, customerConstraintTags: readonly string[]): Recipe {
  const result = validateRecipe({
    id,
    name,
    mealTypes: ["DINNER"],
    customerConstraintTags,
    withinMealTags: [],
    betweenDayTags: [],
  });
  if (result.kind === "invalid") throw new Error("test Recipe is invalid");
  return result.recipe;
}

class FakeCustomerRepository implements CustomerRepository {
  readonly records = new Map<CustomerId, Customer>();

  constructor(customers: readonly Customer[] = []) {
    for (const customer of customers) this.records.set(customer.id, customer);
  }

  async list(): Promise<readonly Customer[]> {
    return [...this.records.values()];
  }

  async find(id: CustomerId): Promise<Customer | null> {
    return this.records.get(id) ?? null;
  }

  async insert(customer: Customer) {
    if (this.records.has(customer.id)) return { kind: "conflict" as const };
    this.records.set(customer.id, customer);
    return { kind: "inserted" as const };
  }

  async replace(customer: Customer) {
    if (!this.records.has(customer.id)) return { kind: "not_found" as const };
    this.records.set(customer.id, customer);
    return { kind: "replaced" as const };
  }
}

class FakeRecipeRepository implements RecipeRepository {
  readonly records = new Map<RecipeId, Recipe>();

  constructor(recipes: readonly Recipe[] = []) {
    for (const recipe of recipes) this.records.set(recipe.id, recipe);
  }

  async list(): Promise<readonly Recipe[]> {
    return [...this.records.values()];
  }

  async find(id: RecipeId): Promise<Recipe | null> {
    return this.records.get(id) ?? null;
  }

  async insert(recipe: Recipe) {
    if (this.records.has(recipe.id)) return { kind: "conflict" as const };
    this.records.set(recipe.id, recipe);
    return { kind: "inserted" as const };
  }

  async replace(recipe: Recipe) {
    if (!this.records.has(recipe.id)) return { kind: "not_found" as const };
    this.records.set(recipe.id, recipe);
    return { kind: "replaced" as const };
  }
}
