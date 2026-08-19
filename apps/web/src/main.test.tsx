// @vitest-environment jsdom

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { LodyaWorkspace } from "./workspace.js";

afterEach(cleanup);

describe("Lodya workspace routing", () => {
  it("mounts Customers at /customers and retains Recipes at /recipes", async () => {
    const customerClient = {
      listCustomers: async () => [],
      createCustomer: async (customer: never) => ({ kind: "success" as const, customer }),
      updateCustomer: async (_id: string, customer: never) => ({
        kind: "success" as const,
        customer,
      }),
    };
    const recipeClient = {
      listRecipes: async () => [],
      createRecipe: async (recipe: never) => ({ kind: "success" as const, recipe }),
      updateRecipe: async (_id: string, recipe: never) => ({ kind: "success" as const, recipe }),
    };
    const { rerender } = render(
      <LodyaWorkspace pathname="/customers" customerCatalogProps={{ client: customerClient }} />,
    );
    expect(await screen.findByRole("heading", { level: 1, name: "Customers" })).toBeTruthy();

    rerender(<LodyaWorkspace pathname="/recipes" recipeCatalogProps={{ client: recipeClient }} />);
    expect(await screen.findByRole("heading", { level: 1, name: "Recipe Catalog" })).toBeTruthy();
  });
});
