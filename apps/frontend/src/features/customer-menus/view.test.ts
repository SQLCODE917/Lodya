import { describe, expect, it } from "vitest";

import { renderCustomerMenus } from "./view.js";
import type { CustomerMenusViewModel } from "./view-model.js";

const ROW: CustomerMenusViewModel["rows"][number] = {
  displayName: "Customer <One>",
  mealPlanDay: "Skipped",
  items: [
    { position: "1", dishName: "Missing <Dish>", missingRecipe: true },
    { position: "2", dishName: "Known", missingRecipe: false },
  ],
};

const READY: CustomerMenusViewModel = {
  phase: "ready",
  caption: "Tuesday Customer Menus",
  options: [{ value: "tuesday", label: "Tuesday", selected: true }],
  rows: [ROW],
};

describe("Customer Menus Renderer", () => {
  it("renders a selector, semantic table, dishes, and warnings", () => {
    const html = renderCustomerMenus(READY);
    expect(html).toContain('<select id="customer-menu-day"');
    expect(html).toContain("<caption>Tuesday Customer Menus</caption>");
    expect(html).toContain("Customer &lt;One&gt;");
    expect(html).toContain("Missing &lt;Dish&gt;");
    expect(html).toContain("Missing Recipe");
  });

  it("renders a no-dishes row and all page states", () => {
    expect(renderCustomerMenus({ ...READY, rows: [{ ...ROW, items: [] }] })).toContain("No dishes");
    expect(renderCustomerMenus({ ...READY, phase: "loading", rows: [] })).toContain("Loading");
    expect(renderCustomerMenus({ ...READY, phase: "failed", rows: [] })).toContain('role="alert"');
    expect(renderCustomerMenus({ ...READY, rows: [] })).toContain('role="status" data-empty-state');
  });
});
