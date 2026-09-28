import { describe, expect, it } from "vitest";

import { buildCustomerSeed, type CustomerDays } from "./customer-days.js";
import {
  CUSTOMER_MENUS_CONTRACT,
  deriveCustomerMenus,
  isCustomerMenusSnapshot,
} from "./customer-menus.js";
import { buildMenuPositionSeed, type MenuPositionSourceRow } from "./menu-assignments.js";
import { buildRecipeSeed, type RecipeSeedSourceRow } from "./recipe-seed.js";

const days = (values: Partial<CustomerDays> = {}): CustomerDays => ({
  monday: null,
  tuesday: null,
  wednesday: null,
  thursday: null,
  friday: null,
  saturday: null,
  sunday: null,
  nextMonday: null,
  ...values,
});
const dishes = (
  values: Partial<MenuPositionSourceRow["dishes"]> = {},
): MenuPositionSourceRow["dishes"] => ({
  monday: null,
  tuesday: null,
  wednesday: null,
  thursday: null,
  friday: null,
  saturday: null,
  sunday: null,
  nextMonday: null,
  ...values,
});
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

function fixture() {
  const customers = buildCustomerSeed([
    { sourceRow: 3, displayName: "Second", days: days({ monday: 4 }) },
    { sourceRow: 2, displayName: "First", days: days({ monday: 1, tuesday: null }) },
  ]);
  const recipes = buildRecipeSeed([recipe]).seed.recipes;
  const positions = buildMenuPositionSeed(
    [
      {
        sourceRow: 3,
        customerDisplayName: "First",
        displayGroup: 3,
        dishes: dishes({ monday: "Missing", tuesday: "Known" }),
      },
      {
        sourceRow: 2,
        customerDisplayName: "First",
        displayGroup: 1,
        dishes: dishes({ monday: "Known" }),
      },
      {
        sourceRow: 4,
        customerDisplayName: "Second",
        displayGroup: 1,
        dishes: dishes({ monday: "Known" }),
      },
    ],
    customers,
    recipes,
  ).menuPositions;
  return { customers, positions };
}

describe("Customer Menus", () => {
  it("derives all days in Customer and Menu Position order with Recipe warnings", async () => {
    const { customers, positions } = fixture();
    const snapshot = await deriveCustomerMenus(
      { list: () => [...customers].reverse(), find: () => null, replace: () => undefined },
      { list: () => [...positions].reverse(), find: () => null, replace: () => undefined },
    );
    expect(Object.keys(snapshot.menus)).toEqual([
      "monday",
      "tuesday",
      "wednesday",
      "thursday",
      "friday",
      "saturday",
      "sunday",
      "nextMonday",
    ]);
    expect(snapshot.menus.monday.map(({ displayName }) => displayName)).toEqual([
      "First",
      "Second",
    ]);
    expect(snapshot.menus.monday[0]).toMatchObject({
      mealPlanDay: 1,
      items: [
        { position: 1, dishName: "Known", displayGroup: 1 },
        { position: 2, dishName: "Missing", recipeSourceKey: null },
      ],
    });
    expect(snapshot.warnings).toEqual([
      expect.objectContaining({
        code: "MISSING_RECIPE",
        customerId: "customer:2",
        planningDay: "monday",
        position: 2,
      }),
    ]);
  });

  it("preserves entered dishes when a Planning Day is skipped", async () => {
    const { customers, positions } = fixture();
    const snapshot = await deriveCustomerMenus(
      { list: () => customers, find: () => null, replace: () => undefined },
      { list: () => positions, find: () => null, replace: () => undefined },
    );
    expect(snapshot.menus.tuesday[0]).toMatchObject({
      mealPlanDay: null,
      items: [{ dishName: "Known", position: 2 }],
    });
    expect(
      snapshot.menus.sunday.every(
        ({ mealPlanDay, items }) => mealPlanDay === null && items.length === 0,
      ),
    ).toBe(true);
  });
});

describe("Customer Menus contract", () => {
  it("round trips a complete Derived View", async () => {
    const { customers, positions } = fixture();
    const snapshot = await deriveCustomerMenus(
      { list: () => customers, find: () => null, replace: () => undefined },
      { list: () => positions, find: () => null, replace: () => undefined },
    );
    expect(CUSTOMER_MENUS_CONTRACT.parseRequest(CUSTOMER_MENUS_CONTRACT.encodeRequest())).toEqual({
      ok: true,
      value: undefined,
    });
    expect(
      CUSTOMER_MENUS_CONTRACT.parseResponse(CUSTOMER_MENUS_CONTRACT.encodeResponse(snapshot)),
    ).toEqual({ ok: true, value: snapshot });
    expect(isCustomerMenusSnapshot(snapshot)).toBe(true);
  });

  it("rejects malformed requests, fields, and primitive values", () => {
    const request = CUSTOMER_MENUS_CONTRACT.encodeRequest();
    for (const invalid of [
      { ...request, path: "/wrong" },
      { ...request, method: "POST" },
      { ...request, body: "x" },
    ])
      expect(CUSTOMER_MENUS_CONTRACT.parseRequest(invalid)).toMatchObject({ ok: false });
    const response = { status: 200, headers: { "content-type": "application/json" }, body: "{}" };
    for (const invalid of [
      { ...response, status: 500 },
      { ...response, headers: {} },
      { ...response, body: "{" },
      { ...response, body: "1" },
      { ...response, body: JSON.stringify({ menus: {}, warnings: [], extra: true }) },
    ])
      expect(CUSTOMER_MENUS_CONTRACT.parseResponse(invalid)).toMatchObject({ ok: false });
  });
});
