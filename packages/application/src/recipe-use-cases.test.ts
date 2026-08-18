import { type Recipe, type RecipeCandidate, type RecipeId, validateRecipe } from "@lodya/domain";
import { describe, expect, it } from "vitest";

import type {
  RecipeInsertResult,
  RecipeReplaceResult,
  RecipeRepository,
} from "./recipe-repository.js";
import { createRecipeUseCases } from "./recipe-use-cases.js";

const ID_A = "11111111-1111-4111-8111-111111111111";
const ID_B = "22222222-2222-4222-8222-222222222222";
const ID_C = "33333333-3333-4333-8333-333333333333";

function candidate(id: string, name = "Apple Bowl"): RecipeCandidate {
  return {
    id,
    name,
    mealTypes: ["BREAKFAST"],
    customerConstraintTags: [],
    withinMealTags: [],
    betweenDayTags: [],
  };
}

function recipe(id: string, name = "Apple Bowl"): Recipe {
  const result = validateRecipe(candidate(id, name));
  if (result.kind !== "valid") throw new Error("test Recipe is invalid");
  return result.recipe;
}

class FakeRecipeRepository implements RecipeRepository {
  readonly records = new Map<RecipeId, Recipe>();
  insertCalls = 0;
  replaceCalls = 0;

  constructor(recipes: readonly Recipe[] = []) {
    for (const item of recipes) this.records.set(item.id, item);
  }

  async list(): Promise<readonly Recipe[]> {
    return [...this.records.values()];
  }

  async find(id: RecipeId): Promise<Recipe | null> {
    return this.records.get(id) ?? null;
  }

  async insert(value: Recipe): Promise<RecipeInsertResult> {
    this.insertCalls += 1;
    if (this.records.has(value.id)) return { kind: "conflict" };
    this.records.set(value.id, value);
    return { kind: "inserted" };
  }

  async replace(value: Recipe): Promise<RecipeReplaceResult> {
    this.replaceCalls += 1;
    if (!this.records.has(value.id)) return { kind: "not_found" };
    this.records.set(value.id, value);
    return { kind: "replaced" };
  }
}

describe("Recipe use cases", () => {
  it("sorts Recipes by exact name and then identifier without changing the Repository order", async () => {
    const repository = new FakeRecipeRepository([
      recipe(ID_C, "Banana Bowl"),
      recipe(ID_B, "Apple Bowl"),
      recipe(ID_A, "Apple Bowl"),
    ]);
    const result = await createRecipeUseCases(repository).listRecipes();
    expect(result.recipes.map(({ id }) => id)).toEqual([ID_A, ID_B, ID_C]);
    expect([...repository.records.keys()]).toEqual([ID_C, ID_B, ID_A]);
  });

  it("creates a valid Recipe", async () => {
    const repository = new FakeRecipeRepository();
    const result = await createRecipeUseCases(repository).createRecipe(candidate(ID_A));
    expect(result).toEqual({ kind: "success", recipe: recipe(ID_A) });
    expect(await repository.find(ID_A as RecipeId)).toEqual(recipe(ID_A));
  });

  it("returns validation without calling insert", async () => {
    const repository = new FakeRecipeRepository();
    const result = await createRecipeUseCases(repository).createRecipe(candidate(""));
    expect(result).toEqual({
      kind: "validation",
      issues: [expect.objectContaining({ path: "/id", code: "required" })],
    });
    expect(repository.insertCalls).toBe(0);
  });

  it("returns conflict for an existing identifier while duplicate names remain valid", async () => {
    const repository = new FakeRecipeRepository([recipe(ID_A, "Shared Name")]);
    const useCases = createRecipeUseCases(repository);
    expect(await useCases.createRecipe(candidate(ID_A, "Different Name"))).toEqual({
      kind: "conflict",
      id: ID_A,
    });
    expect(await useCases.createRecipe(candidate(ID_B, "Shared Name"))).toEqual({
      kind: "success",
      recipe: recipe(ID_B, "Shared Name"),
    });
  });

  it("replaces every mutable Recipe value", async () => {
    const repository = new FakeRecipeRepository([recipe(ID_A)]);
    const result = await createRecipeUseCases(repository).updateRecipe(ID_A, {
      name: "Updated Bowl",
      mealTypes: ["DINNER"],
      customerConstraintTags: ["NO_PORK"],
      withinMealTags: ["FRUIT"],
      betweenDayTags: ["NR1"],
    });
    expect(result).toEqual({
      kind: "success",
      recipe: expect.objectContaining({ id: ID_A, name: "Updated Bowl", mealTypes: ["DINNER"] }),
    });
    expect(repository.replaceCalls).toBe(1);
  });

  it("returns not-found for an unknown identifier", async () => {
    const repository = new FakeRecipeRepository();
    const result = await createRecipeUseCases(repository).updateRecipe(ID_A, {
      ...candidate(ID_A),
    });
    expect(result).toEqual({ kind: "not_found", id: ID_A });
  });

  it("returns validation before replacing", async () => {
    const repository = new FakeRecipeRepository([recipe(ID_A)]);
    const result = await createRecipeUseCases(repository).updateRecipe(ID_A, {
      name: "",
      mealTypes: [],
      customerConstraintTags: [],
      withinMealTags: [],
      betweenDayTags: [],
    });
    expect(result.kind).toBe("validation");
    expect(repository.replaceCalls).toBe(0);
  });
});
