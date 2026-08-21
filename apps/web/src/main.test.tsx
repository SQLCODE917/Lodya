// @vitest-environment jsdom

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { LodyaApplicationShell } from "./application-shell.js";

afterEach(cleanup);

describe("Lodya Application Shell routing", () => {
  it("mounts Schedule and Customers by pathname and retains Recipes", async () => {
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
    const scheduleClient = {
      listPlanTemplates: async () => [],
      createPlanTemplate: async (planTemplate: never) => ({
        kind: "success" as const,
        planTemplate,
      }),
      updatePlanTemplate: async (_id: string, planTemplate: never) => ({
        kind: "success" as const,
        planTemplate,
      }),
      listSubscriptions: async () => [],
      createSubscription: async (subscription: never) => ({
        kind: "success" as const,
        subscription,
      }),
      updateSubscription: async (_id: string, subscription: never) => ({
        kind: "success" as const,
        subscription,
      }),
      listRecipes: async () => [],
      listCustomers: async () => [],
    };
    const kitchenPlanClient = {
      getKitchenPlan: async () => null,
      listRevisions: async () => [],
      generateKitchenPlan: async () => ({ kind: "success" as const, storedPlan: null as never }),
      replaceKitchenPlan: async () => ({ kind: "success" as const, storedPlan: null as never }),
      listRecipes: async () => [],
      listCustomers: async () => [],
    };
    const { rerender } = render(
      <LodyaApplicationShell
        pathname="/customers"
        customerCatalogProps={{ client: customerClient }}
      />,
    );
    expect(await screen.findByRole("heading", { level: 1, name: "Customers" })).toBeTruthy();

    rerender(
      <LodyaApplicationShell
        pathname="/schedule"
        scheduleScreenProps={{ client: scheduleClient }}
      />,
    );
    expect(await screen.findByRole("heading", { level: 1, name: "Schedule" })).toBeTruthy();

    rerender(
      <LodyaApplicationShell
        pathname="/plans"
        kitchenPlanScreenProps={{ client: kitchenPlanClient }}
      />,
    );
    expect(await screen.findByRole("heading", { level: 1, name: "Kitchen Plans" })).toBeTruthy();

    rerender(
      <LodyaApplicationShell pathname="/recipes" recipeCatalogProps={{ client: recipeClient }} />,
    );
    expect(await screen.findByRole("heading", { level: 1, name: "Recipe Catalog" })).toBeTruthy();
  });
});
