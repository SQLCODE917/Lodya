import {
  buildCustomerSeed,
  buildMenuPositionSeed,
  buildRecipeSeed,
  deriveCustomerMenus,
  type CustomerDays,
  type MenuPositionSourceRow,
  type RecipeSeedSourceRow,
} from "@lodya/core";
import { describe, expect, it } from "vitest";

import {
  INITIAL_CUSTOMER_MENUS_STATE,
  reduceCustomerMenus,
  renderCustomerMenus,
} from "./customer-menus-ui.js";

const days: CustomerDays = {
  monday: 1,
  tuesday: null,
  wednesday: null,
  thursday: null,
  friday: null,
  saturday: null,
  sunday: null,
  nextMonday: null,
};
const dishes: MenuPositionSourceRow["dishes"] = {
  monday: "Known",
  tuesday: "Missing <Dish>",
  wednesday: null,
  thursday: null,
  friday: null,
  saturday: null,
  sunday: null,
  nextMonday: null,
};
const recipe: RecipeSeedSourceRow = {
  sourceRow: 2,
  chineseDishName: "Known",
  rawIngredient: null,
  rawAmount: null,
  cookedIngredient: null,
  cookedAmount: null,
  chineseNote: null,
  englishDishName: "Known",
  englishRawIngredient: null,
  englishAmount: null,
  englishNote: null,
};

async function snapshot() {
  const customers = buildCustomerSeed([{ sourceRow: 2, displayName: "Customer <One>", days }]);
  const positions = buildMenuPositionSeed(
    [{ sourceRow: 2, customerDisplayName: "Customer <One>", displayGroup: 1, dishes }],
    customers,
    buildRecipeSeed([recipe]).seed.recipes,
  ).menuPositions;
  return deriveCustomerMenus(
    { list: () => customers, find: () => null, replace: () => undefined },
    { list: () => positions, find: () => null, replace: () => undefined },
  );
}

describe("Customer Menus UI", () => {
  it("renders a native Planning Day selector and semantic Customer table", async () => {
    const state = reduceCustomerMenus(INITIAL_CUSTOMER_MENUS_STATE, {
      type: "loaded",
      snapshot: await snapshot(),
    }).state;
    const html = renderCustomerMenus(state);
    expect(html).toContain('<select id="customer-menu-day"');
    expect(html).toContain("<caption>Monday Customer Menus</caption>");
    expect(html).toContain("Customer &lt;One&gt;");
    expect(html).toContain("Day 1");
    expect(html).toContain("Known");
  });

  it("selects a skipped day without discarding its entered dishes or warning", async () => {
    const loaded = reduceCustomerMenus(INITIAL_CUSTOMER_MENUS_STATE, {
      type: "loaded",
      snapshot: await snapshot(),
    }).state;
    const selected = reduceCustomerMenus(loaded, { type: "daySelected", day: "tuesday" }).state;
    const html = renderCustomerMenus(selected);
    expect(html).toContain("<caption>Tuesday Customer Menus</caption>");
    expect(html).toContain("Skipped");
    expect(html).toContain("Missing &lt;Dish&gt;");
    expect(html).toContain("Missing Recipe");
  });

  it("renders loading and failure states", () => {
    expect(renderCustomerMenus(INITIAL_CUSTOMER_MENUS_STATE)).toContain("Loading");
    expect(
      renderCustomerMenus(
        reduceCustomerMenus(INITIAL_CUSTOMER_MENUS_STATE, { type: "failed" }).state,
      ),
    ).toContain('role="alert"');
  });
});
