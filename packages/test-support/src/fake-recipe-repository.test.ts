import type { RecipeRepository } from "@lodya/application";
import { type RecipeId, validateRecipe } from "@lodya/domain";
import { describe, expect, it } from "vitest";

import { FakeRecipeRepository } from "./fake-recipe-repository.js";

const ID = "11111111-1111-4111-8111-111111111111";

function validRecipe() {
  const result = validateRecipe({
    id: ID,
    name: "Apple Bowl",
    mealTypes: ["BREAKFAST"],
    customerConstraintTags: [],
    withinMealTags: [],
    betweenDayTags: [],
  });
  if (result.kind !== "valid") throw new Error("test Recipe is invalid");
  return result.recipe;
}

describe("FakeRecipeRepository", () => {
  it("satisfies list, find, insert, conflict, replace, and not-found Port outcomes", async () => {
    const repository: RecipeRepository = new FakeRecipeRepository();
    const recipe = validRecipe();
    expect(await repository.list()).toEqual([]);
    expect(await repository.find(ID as RecipeId)).toBeNull();
    expect(await repository.insert(recipe)).toEqual({ kind: "inserted" });
    expect(await repository.insert(recipe)).toEqual({ kind: "conflict" });
    expect(await repository.find(recipe.id)).toEqual(recipe);
    expect(await repository.replace({ ...recipe, name: "Updated" })).toEqual({ kind: "replaced" });
    expect((await repository.find(recipe.id))?.name).toBe("Updated");
    expect(
      await repository.replace({
        ...recipe,
        id: "22222222-2222-4222-8222-222222222222" as RecipeId,
      }),
    ).toEqual({ kind: "not_found" });
  });
});
