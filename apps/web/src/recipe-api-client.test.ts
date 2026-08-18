import type { ApiErrorJson, RecipeJson, RecipeUpdateJson } from "@lodya/api-contracts";
import { describe, expect, it, vi } from "vitest";

import {
  createRecipeApiClient,
  RecipeApiClientError,
  type RecipeApiResponseError,
} from "./recipe-api-client.js";

const RECIPE: RecipeJson = {
  id: "00000000-0000-4000-8000-000000000001",
  name: "Apple Porridge",
  meal_types: ["BREAKFAST"],
  customer_constraint_tags: ["VEGAN"],
  within_meal_tags: ["WARM"],
  between_day_tags: ["OATS"],
};

const API_ERROR: ApiErrorJson = {
  error: {
    code: "INVALID_RECIPE",
    message: "Recipe validation failed.",
    issues: [{ path: "/name", code: "blank", message: "Recipe name must not be blank." }],
  },
};

describe("Recipe API client", () => {
  it("parses list responses and normalizes a trailing base URL slash", async () => {
    const fetchValue = responseFetch({ recipes: [RECIPE] });
    const client = createRecipeApiClient(fetchValue, "http://local.test/");

    await expect(client.listRecipes()).resolves.toEqual([RECIPE]);
    expect(fetchValue).toHaveBeenCalledWith("http://local.test/api/recipes");
  });

  it("sends and parses complete Recipe creates", async () => {
    const fetchValue = responseFetch({ recipe: RECIPE }, 201);
    const client = createRecipeApiClient(fetchValue);

    await expect(client.createRecipe(RECIPE)).resolves.toEqual({
      kind: "success",
      recipe: RECIPE,
    });
    expect(fetchValue).toHaveBeenCalledWith("/api/recipes", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(RECIPE),
    });
  });

  it("sends updates without an identifier and returns parsed expected errors", async () => {
    const update: RecipeUpdateJson = {
      name: RECIPE.name,
      meal_types: RECIPE.meal_types,
      customer_constraint_tags: RECIPE.customer_constraint_tags,
      within_meal_tags: RECIPE.within_meal_tags,
      between_day_tags: RECIPE.between_day_tags,
    };
    const fetchValue = responseFetch(API_ERROR, 422);
    const client = createRecipeApiClient(fetchValue);

    await expect(client.updateRecipe(RECIPE.id, update)).resolves.toEqual({
      kind: "error",
      error: API_ERROR.error,
    });
    expect(fetchValue).toHaveBeenCalledWith(`/api/recipes/${RECIPE.id}`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(update),
    });
  });

  it("rejects malformed successful and expected-error responses", async () => {
    const malformedSuccess = createRecipeApiClient(responseFetch({ recipe: {} }));
    await expect(malformedSuccess.createRecipe(RECIPE)).rejects.toBeInstanceOf(
      RecipeApiClientError,
    );

    const malformedError = createRecipeApiClient(responseFetch({ message: "no" }, 500));
    await expect(malformedError.createRecipe(RECIPE)).rejects.toBeInstanceOf(RecipeApiClientError);
  });

  it("rejects invalid JSON and exposes parsed list errors without losing issues", async () => {
    const invalidJson = vi
      .fn<typeof fetch>()
      .mockResolvedValue(
        new Response("not json", { status: 200, headers: { "content-type": "application/json" } }),
      );
    await expect(createRecipeApiClient(invalidJson).listRecipes()).rejects.toBeInstanceOf(
      RecipeApiClientError,
    );

    const client = createRecipeApiClient(responseFetch(API_ERROR, 500));
    await expect(client.listRecipes()).rejects.toMatchObject({
      name: "RecipeApiResponseError",
      error: API_ERROR.error,
    } satisfies Partial<RecipeApiResponseError>);
  });
});

function responseFetch(value: unknown, status = 200) {
  return vi.fn<typeof fetch>().mockResolvedValue(
    new Response(JSON.stringify(value), {
      status,
      headers: { "content-type": "application/json" },
    }),
  );
}
