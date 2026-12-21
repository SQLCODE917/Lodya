import { describe, expect, it } from "vitest";

import {
  APPLICATION_SECTIONS,
  createApplicationNavigationState,
  updateApplicationNavigation,
} from "./controller.js";

describe("Application Navigation Controller", () => {
  it("owns the ordered section identifiers and labels", () => {
    expect(APPLICATION_SECTIONS).toEqual([
      { id: "week", label: "Weekly schedule" },
      { id: "status", label: "Status" },
      { id: "recipes", label: "Recipes" },
      { id: "settings", label: "Settings" },
      { id: "orders", label: "Orders" },
      { id: "service-scheduling", label: "Service Scheduling" },
      { id: "customer-days", label: "Customer Days" },
      { id: "menu-assignments", label: "Menu Assignments" },
      { id: "customer-menus", label: "Customer Menus" },
      { id: "production-list", label: "Production List" },
      { id: "healthy-meals", label: "Healthy Meals" },
      { id: "free-tastings", label: "Free Tastings" },
    ]);
  });

  it("defaults empty and unknown fragments to Weekly schedule", () => {
    expect(createApplicationNavigationState("")).toEqual({ selected: "week" });
    expect(createApplicationNavigationState("#unknown")).toEqual({ selected: "week" });
  });

  it("selects known fragments during initialization and navigation", () => {
    const state = createApplicationNavigationState("#orders");
    expect(state).toEqual({ selected: "orders" });
    expect(
      updateApplicationNavigation(state, {
        type: "fragment-changed",
        fragment: "#customer-days",
      }),
    ).toEqual({ selected: "customer-days" });
  });
});
