// @vitest-environment jsdom

import { readFile, readdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import axe from "axe-core";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  APPLICATION_ROUTES,
  LodyaApplicationShell,
  resolveApplicationRoute,
} from "./application-shell.js";

afterEach(() => {
  cleanup();
  window.history.replaceState({}, "", "/");
});

function clients() {
  return {
    customer: {
      listCustomers: vi.fn(async () => []),
      createCustomer: vi.fn(async (customer: never) => ({
        kind: "success" as const,
        customer,
      })),
      updateCustomer: vi.fn(async (_id: string, customer: never) => ({
        kind: "success" as const,
        customer,
      })),
    },
    recipe: {
      listRecipes: vi.fn(async () => []),
      createRecipe: vi.fn(async (recipe: never) => ({ kind: "success" as const, recipe })),
      updateRecipe: vi.fn(async (_id: string, recipe: never) => ({
        kind: "success" as const,
        recipe,
      })),
    },
    schedule: {
      listPlanTemplates: vi.fn(async () => []),
      createPlanTemplate: vi.fn(async (planTemplate: never) => ({
        kind: "success" as const,
        planTemplate,
      })),
      updatePlanTemplate: vi.fn(async (_id: string, planTemplate: never) => ({
        kind: "success" as const,
        planTemplate,
      })),
      listSubscriptions: vi.fn(async () => []),
      createSubscription: vi.fn(async (subscription: never) => ({
        kind: "success" as const,
        subscription,
      })),
      updateSubscription: vi.fn(async (_id: string, subscription: never) => ({
        kind: "success" as const,
        subscription,
      })),
      listRecipes: vi.fn(async () => []),
      listCustomers: vi.fn(async () => []),
    },
    plans: {
      getKitchenPlan: vi.fn(async () => null),
      listRevisions: vi.fn(async () => []),
      generateKitchenPlan: vi.fn(async () => ({
        kind: "success" as const,
        storedPlan: null as never,
      })),
      replaceKitchenPlan: vi.fn(async () => ({
        kind: "success" as const,
        storedPlan: null as never,
      })),
      listRecipes: vi.fn(async () => []),
      listCustomers: vi.fn(async () => []),
    },
  };
}

function shellProps(values: ReturnType<typeof clients>) {
  return {
    customerCatalogProps: { client: values.customer },
    recipeCatalogProps: { client: values.recipe },
    scheduleScreenProps: { client: values.schedule },
    kitchenPlanScreenProps: { client: values.plans },
  };
}

describe("LodyaApplicationShell", () => {
  it("keeps account controls, stack inspection, and server imports out of browser production", async () => {
    const sourceRoot = dirname(fileURLToPath(import.meta.url));
    const sources = (await readdir(sourceRoot)).filter(
      (name) => /\.(?:ts|tsx)$/.test(name) && !name.includes(".test."),
    );
    const source = (
      await Promise.all(sources.map((name) => readFile(join(sourceRoot, name), "utf8")))
    ).join("\n");
    expect(source).not.toMatch(/\b(?:login|logout|account|sign in|sign up)\b/i);
    expect(source).not.toMatch(/\.stack\b/);
    expect(source).not.toMatch(
      /from ["'](?:node:|@lodya\/(?:domain|application|adapters|api)["'])/,
    );
  });

  it("resolves the landing route, canonical routes, trailing slashes, and missing paths", () => {
    expect(resolveApplicationRoute("/")).toBe("/recipes");
    for (const route of APPLICATION_ROUTES) {
      expect(resolveApplicationRoute(route.path)).toBe(route.path);
      expect(resolveApplicationRoute(`${route.path}/`)).toBe(route.path);
    }
    expect(resolveApplicationRoute("/unknown")).toBe("not_found");
  });

  it("navigates all workspaces, marks the active link, and restores history", async () => {
    window.history.replaceState({}, "", "/recipes");
    const values = clients();
    render(<LodyaApplicationShell {...shellProps(values)} />);
    expect(await screen.findByRole("heading", { level: 1, name: "Recipe Catalog" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Recipes" }).getAttribute("aria-current")).toBe("page");

    const user = userEvent.setup();
    await user.click(screen.getByRole("link", { name: "Customers" }));
    expect(await screen.findByRole("heading", { level: 1, name: "Customers" })).toBeTruthy();
    expect(window.location.pathname).toBe("/customers");
    expect(screen.getByRole("link", { name: "Customers" }).getAttribute("aria-current")).toBe(
      "page",
    );

    await user.click(screen.getByRole("link", { name: "Schedule" }));
    expect(await screen.findByRole("heading", { level: 1, name: "Schedule" })).toBeTruthy();
    await user.click(screen.getByRole("link", { name: "Plans" }));
    expect(await screen.findByRole("heading", { level: 1, name: "Kitchen Plans" })).toBeTruthy();

    window.history.pushState({}, "", "/recipes");
    fireEvent.popState(window);
    expect(await screen.findByRole("heading", { level: 1, name: "Recipe Catalog" })).toBeTruthy();
  });

  it("renders a local not-found view without reading any API", () => {
    const values = clients();
    render(<LodyaApplicationShell pathname="/unknown" {...shellProps(values)} />);
    expect(screen.getByRole("heading", { level: 1, name: "Page not found" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Open Recipes" })).toBeTruthy();
    for (const client of Object.values(values)) {
      for (const method of Object.values(client)) expect(method).not.toHaveBeenCalled();
    }
  });

  it("places skip and workspace navigation first in keyboard order", async () => {
    render(<LodyaApplicationShell pathname="/unknown" />);
    const user = userEvent.setup();
    await user.tab();
    expect(document.activeElement).toBe(screen.getByRole("link", { name: "Skip to workspace" }));
    for (const { label } of APPLICATION_ROUTES) {
      await user.tab();
      expect(document.activeElement).toBe(screen.getByRole("link", { name: label }));
    }
    await user.tab();
    expect(document.activeElement).toBe(screen.getByRole("link", { name: "Open Recipes" }));
  });

  it.each([
    ["/recipes", "No Recipes have been added."],
    ["/customers", "No Customers have been added."],
    ["/schedule", "No Plan Templates have been added."],
    ["/plans", "No Service Date selected"],
  ])("has no automated accessibility violations at %s", async (pathname, settledText) => {
    const values = clients();
    const { container } = render(
      <LodyaApplicationShell pathname={pathname} {...shellProps(values)} />,
    );
    await screen.findByText(settledText);
    const result = await axe.run(container, {
      rules: { "color-contrast": { enabled: false } },
    });
    expect(result.violations).toEqual([]);
  });

  it("uses text and semantics as well as color for active and error states", async () => {
    const values = clients();
    values.recipe.listRecipes.mockRejectedValueOnce(new Error("offline"));
    render(<LodyaApplicationShell pathname="/recipes" {...shellProps(values)} />);
    expect((await screen.findByRole("alert")).textContent).toBe(
      "Recipes could not be loaded from the local API.",
    );
    expect(screen.getByRole("link", { name: "Recipes" }).getAttribute("aria-current")).toBe("page");
  });

  it("contains no account or authentication control", async () => {
    const values = clients();
    const { container } = render(
      <LodyaApplicationShell pathname="/recipes" {...shellProps(values)} />,
    );
    await waitFor(() => expect(values.recipe.listRecipes).toHaveBeenCalledOnce());
    expect(container.textContent).not.toMatch(/login|log in|logout|account|sign in|sign up/i);
  });
});
