// @vitest-environment jsdom

import type { RecipeJson } from "@lodya/api-contracts";
import { cleanup, render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { RecipeApiClient, RecipeWriteResult } from "./recipe-api-client.js";
import { RecipeCatalog } from "./recipe-catalog.js";

const RECIPE: RecipeJson = {
  id: "00000000-0000-4000-8000-000000000001",
  name: "Apple Porridge",
  meal_types: ["BREAKFAST"],
  customer_constraint_tags: ["VEGAN"],
  within_meal_tags: ["WARM"],
  between_day_tags: ["OATS"],
};
const NEW_ID = "00000000-0000-4000-8000-000000000002";

afterEach(cleanup);

describe("Recipe Catalog", () => {
  it("shows loading, empty, and load-error states", async () => {
    const first = deferred<readonly RecipeJson[]>();
    const client = makeClient({ listRecipes: vi.fn(() => first.promise) });
    const { rerender } = render(<RecipeCatalog client={client} createRecipeId={() => NEW_ID} />);

    expect(screen.getByRole("status").textContent).toContain("Loading Recipes");
    first.resolve([]);
    expect(await screen.findByText("No Recipes have been added.")).toBeTruthy();

    rerender(
      <RecipeCatalog
        client={makeClient({ listRecipes: vi.fn().mockRejectedValue(new Error("offline")) })}
        createRecipeId={() => NEW_ID}
      />,
    );
    expect((await screen.findByRole("alert")).textContent).toContain(
      "Recipes could not be loaded from the local API.",
    );
  });

  it("generates an identifier, prevents duplicate submission, and refreshes after create", async () => {
    const created = { ...RECIPE, id: NEW_ID, name: "Carrot Soup", within_meal_tags: [] };
    const createResult = deferred<RecipeWriteResult>();
    const listRecipes = vi.fn<RecipeApiClient["listRecipes"]>();
    listRecipes.mockResolvedValueOnce([]).mockResolvedValueOnce([created]);
    const createRecipe = vi.fn<RecipeApiClient["createRecipe"]>(() => createResult.promise);
    const client = makeClient({ listRecipes, createRecipe });
    const user = userEvent.setup();
    render(<RecipeCatalog client={client} createRecipeId={() => NEW_ID} />);
    await screen.findByText("No Recipes have been added.");

    expect((screen.getByLabelText("Recipe identifier") as HTMLInputElement).value).toBe(NEW_ID);
    await user.type(screen.getByLabelText("Recipe name"), "Carrot Soup");
    screen.getByRole("checkbox", { name: "LUNCH" }).focus();
    await user.keyboard("[Space]");
    screen.getByRole("button", { name: "Add Customer Constraint Tags" }).focus();
    await user.keyboard("[Enter]");
    await user.type(screen.getByLabelText("Customer Constraint Tags 1"), "VEGAN");
    screen.getByRole("button", { name: "Create Recipe" }).focus();
    await user.keyboard("[Enter]");

    const saving = screen.getByRole("button", { name: "Saving…" }) as HTMLButtonElement;
    expect(saving.disabled).toBe(true);
    await user.click(saving);
    expect(createRecipe).toHaveBeenCalledTimes(1);

    createResult.resolve({ kind: "success", recipe: created });
    expect(await screen.findByText("Carrot Soup")).toBeTruthy();
    expect(listRecipes).toHaveBeenCalledTimes(2);
    expect(createRecipe).toHaveBeenCalledWith({
      id: NEW_ID,
      name: "Carrot Soup",
      meal_types: ["LUNCH"],
      customer_constraint_tags: ["VEGAN"],
      within_meal_tags: [],
      between_day_tags: [],
    });
  });

  it("associates API issues with fields and preserves submitted values", async () => {
    const createRecipe = vi.fn<RecipeApiClient["createRecipe"]>().mockResolvedValue({
      kind: "error",
      error: {
        code: "INVALID_RECIPE",
        message: "Recipe validation failed.",
        issues: [
          { path: "/name", code: "surrounding_whitespace", message: "Remove outer spaces." },
          { path: "/within_meal_tags/0", code: "invalid_tag", message: "Use uppercase tags." },
        ],
      },
    });
    const user = userEvent.setup();
    render(<RecipeCatalog client={makeClient({ createRecipe })} createRecipeId={() => NEW_ID} />);
    await screen.findByText("No Recipes have been added.");

    await user.type(screen.getByLabelText("Recipe name"), " Porridge ");
    await user.click(screen.getByRole("checkbox", { name: "BREAKFAST" }));
    await user.click(screen.getByRole("button", { name: "Add Within-Meal Tags" }));
    await user.type(screen.getByLabelText("Within-Meal Tags 1"), "warm");
    await user.click(screen.getByRole("button", { name: "Create Recipe" }));

    expect(await screen.findByText("Remove outer spaces.")).toBeTruthy();
    expect(screen.getByText("Use uppercase tags.")).toBeTruthy();
    expect((screen.getByLabelText("Recipe name") as HTMLInputElement).value).toBe(" Porridge ");
    expect((screen.getByLabelText("Within-Meal Tags 1") as HTMLInputElement).value).toBe("warm");
    expect(screen.getByLabelText("Recipe name").getAttribute("aria-describedby")).toBe(
      "error--name",
    );
  });

  it("loads an existing Recipe, updates mutable fields, and refreshes the list", async () => {
    const updated = { ...RECIPE, name: "Pear Porridge" };
    const listRecipes = vi.fn<RecipeApiClient["listRecipes"]>();
    listRecipes.mockResolvedValueOnce([RECIPE]).mockResolvedValueOnce([updated]);
    const updateRecipe = vi.fn<RecipeApiClient["updateRecipe"]>().mockResolvedValue({
      kind: "success",
      recipe: updated,
    });
    const user = userEvent.setup();
    render(
      <RecipeCatalog
        client={makeClient({ listRecipes, updateRecipe })}
        createRecipeId={() => NEW_ID}
      />,
    );
    await screen.findByText(RECIPE.name);

    await user.click(screen.getByRole("button", { name: `Edit ${RECIPE.name}` }));
    const name = screen.getByLabelText("Recipe name");
    await user.clear(name);
    await user.type(name, updated.name);
    expect((screen.getByLabelText("Recipe identifier") as HTMLInputElement).readOnly).toBe(true);
    await user.click(screen.getByRole("button", { name: "Update Recipe" }));

    expect(await screen.findByText(updated.name)).toBeTruthy();
    expect(updateRecipe).toHaveBeenCalledWith(RECIPE.id, {
      name: updated.name,
      meal_types: RECIPE.meal_types,
      customer_constraint_tags: RECIPE.customer_constraint_tags,
      within_meal_tags: RECIPE.within_meal_tags,
      between_day_tags: RECIPE.between_day_tags,
    });
  });

  it("supports labelled tag removal and keyboard focus order", async () => {
    const user = userEvent.setup();
    render(<RecipeCatalog client={makeClient()} createRecipeId={() => NEW_ID} />);
    await screen.findByText("No Recipes have been added.");

    await user.click(screen.getByRole("button", { name: "Add Between-Day Tags" }));
    const tag = screen.getByLabelText("Between-Day Tags 1");
    await user.type(tag, "OATS");
    expect((tag as HTMLInputElement).value).toBe("OATS");
    await user.click(screen.getByRole("button", { name: "Remove Between-Day Tags 1" }));
    expect(screen.queryByLabelText("Between-Day Tags 1")).toBeNull();

    await user.tab();
    expect(document.activeElement).not.toBe(document.body);
  });

  it("retains the form when an unexpected request failure occurs", async () => {
    const user = userEvent.setup();
    render(
      <RecipeCatalog
        client={makeClient({ createRecipe: vi.fn().mockRejectedValue(new Error("offline")) })}
        createRecipeId={() => NEW_ID}
      />,
    );
    await screen.findByText("No Recipes have been added.");
    await user.type(screen.getByLabelText("Recipe name"), "Soup");
    await user.click(screen.getByRole("checkbox", { name: "DINNER" }));
    await user.click(screen.getByRole("button", { name: "Create Recipe" }));

    expect(
      await screen.findByText("The Recipe request could not reach the local API."),
    ).toBeTruthy();
    expect((screen.getByLabelText("Recipe name") as HTMLInputElement).value).toBe("Soup");
  });
});

function makeClient(overrides: Partial<RecipeApiClient> = {}): RecipeApiClient {
  return {
    listRecipes: async () => [],
    createRecipe: async (recipe) => ({ kind: "success", recipe }),
    updateRecipe: async (id, recipe) => ({
      kind: "success",
      recipe: { id, ...recipe },
    }),
    ...overrides,
  };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}
