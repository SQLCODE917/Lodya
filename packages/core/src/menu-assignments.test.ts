import { describe, expect, it, vi } from "vitest";

import { buildCustomerSeed, type CustomerDays } from "./customer-days.js";
import {
  LIST_MENU_POSITIONS_CONTRACT,
  UPDATE_MENU_POSITION_CONTRACT,
  MenuPositionSeedValidationError,
  buildMenuPositionSeed,
  listMenuPositions,
  updateMenuPosition,
  type MenuPositionPort,
  type MenuPositionSourceRow,
} from "./menu-assignments.js";
import type { RecipeCatalogPort } from "./recipe-catalog.js";
import { buildRecipeSeed, type RecipeSeedSourceRow } from "./recipe-seed.js";

const blankDays: CustomerDays = {
  monday: null,
  tuesday: null,
  wednesday: null,
  thursday: null,
  friday: null,
  saturday: null,
  sunday: null,
  nextMonday: null,
};
const blankDishes: MenuPositionSourceRow["dishes"] = {
  monday: null,
  tuesday: null,
  wednesday: null,
  thursday: null,
  friday: null,
  saturday: null,
  sunday: null,
  nextMonday: null,
};
const customer = (sourceRow: number, displayName = "Customer") => ({
  sourceRow,
  displayName,
  days: blankDays,
});
const recipeRow = (sourceRow: number, chineseDishName: string): RecipeSeedSourceRow => ({
  sourceRow,
  chineseDishName,
  rawIngredient: null,
  rawAmount: null,
  cookedIngredient: null,
  cookedAmount: null,
  chineseNote: null,
  englishDishName: "Recipe",
  englishRawIngredient: null,
  englishAmount: null,
  englishNote: null,
});
const menuRow = (
  sourceRow: number,
  values: Partial<MenuPositionSourceRow> = {},
): MenuPositionSourceRow => ({
  sourceRow,
  customerDisplayName: "Customer",
  displayGroup: 1,
  dishes: { ...blankDishes, monday: "Known", friday: "Missing" },
  ...values,
});

function fixtures() {
  return {
    customers: buildCustomerSeed([customer(2)]),
    recipes: buildRecipeSeed([recipeRow(2, "Known")]).seed.recipes,
  };
}

describe("Menu Position seed", () => {
  it("creates ordered positions, exact Recipe links, empty cells, and warnings", () => {
    const { customers, recipes } = fixtures();
    const result = buildMenuPositionSeed([menuRow(3), menuRow(2)], customers, recipes);
    expect(
      result.menuPositions.map(({ menuPositionId, position }) => ({ menuPositionId, position })),
    ).toEqual([
      { menuPositionId: "menu-position:2", position: 1 },
      { menuPositionId: "menu-position:3", position: 2 },
    ]);
    expect(result.menuPositions[0]?.assignments).toMatchObject({
      monday: { dishName: "Known", recipeSourceKey: "zh:Known" },
      tuesday: null,
      friday: { dishName: "Missing", recipeSourceKey: null },
    });
    expect(result.diagnostics).toHaveLength(2);
    expect(result.diagnostics[0]).toMatchObject({
      severity: "warning",
      code: "MISSING_RECIPE",
      cell: "F2",
    });
  });

  it.each([
    [[menuRow(1)], [customer(2)], "SOURCE_ROW_INVALID"],
    [[menuRow(2), menuRow(2)], [customer(2)], "DUPLICATE_SOURCE_ROW"],
    [[menuRow(2, { displayGroup: 0 })], [customer(2)], "DISPLAY_GROUP_INVALID"],
    [[menuRow(2, { customerDisplayName: "Absent" })], [customer(2)], "MISSING_CUSTOMER"],
    [[menuRow(2)], [customer(2), customer(3)], "AMBIGUOUS_CUSTOMER"],
    [[menuRow(2, { dishes: { ...blankDishes, monday: " " } })], [customer(2)], "DISH_NAME_INVALID"],
  ] as const)("rejects invalid source relationships %#", (rows, customerRows, code) => {
    const recipes = fixtures().recipes;
    expect(() =>
      buildMenuPositionSeed(rows, buildCustomerSeed(customerRows), recipes),
    ).toThrowError(MenuPositionSeedValidationError);
    try {
      buildMenuPositionSeed(rows, buildCustomerSeed(customerRows), recipes);
    } catch (error) {
      expect(
        (error as MenuPositionSeedValidationError).diagnostics.some(
          (diagnostic) => diagnostic.code === code,
        ),
      ).toBe(true);
    }
  });
});

describe("Menu Position use cases", () => {
  it("lists positions in source order and reports unresolved Recipe warnings", async () => {
    const { customers, recipes } = fixtures();
    const positions = buildMenuPositionSeed(
      [menuRow(2), menuRow(3)],
      customers,
      recipes,
    ).menuPositions;
    await expect(
      listMenuPositions({
        list: () => [...positions].reverse(),
        find: () => null,
        replace: () => undefined,
      }),
    ).resolves.toMatchObject({
      menuPositions: positions,
      warnings: [
        { code: "MISSING_RECIPE", cell: "F2" },
        { code: "MISSING_RECIPE", cell: "F3" },
      ],
    });
  });

  it("re-resolves Recipes and replaces one complete Menu Position", async () => {
    const { customers, recipes } = fixtures();
    const existing = buildMenuPositionSeed([menuRow(2)], customers, recipes).menuPositions[0];
    if (existing === undefined) throw new Error("Expected a Menu Position fixture.");
    const replace = vi.fn<MenuPositionPort["replace"]>();
    const port: MenuPositionPort = { list: () => [existing], find: () => existing, replace };
    const recipePort: RecipeCatalogPort = {
      list: () => recipes,
      find: () => null,
      replace: () => undefined,
    };
    const candidate = {
      ...existing,
      displayGroup: 4,
      assignments: {
        ...existing.assignments,
        monday: null,
        tuesday: { planningDay: "tuesday" as const, dishName: "Known", recipeSourceKey: null },
      },
    };
    await expect(updateMenuPosition(candidate, port, recipePort)).resolves.toMatchObject({
      outcome: "updated",
      menuPosition: {
        displayGroup: 4,
        assignments: { monday: null, tuesday: { recipeSourceKey: "zh:Known" } },
      },
    });
    expect(replace).toHaveBeenCalledOnce();
  });

  it("returns invalid and not-found results without writes", async () => {
    const { customers, recipes } = fixtures();
    const existing = buildMenuPositionSeed([menuRow(2)], customers, recipes).menuPositions[0];
    if (existing === undefined) throw new Error("Expected a Menu Position fixture.");
    const replace = vi.fn<MenuPositionPort["replace"]>();
    const recipePort: RecipeCatalogPort = {
      list: () => recipes,
      find: () => null,
      replace: () => undefined,
    };
    await expect(
      updateMenuPosition(
        { ...existing, displayGroup: 0 },
        { list: () => [], find: () => existing, replace },
        recipePort,
      ),
    ).resolves.toMatchObject({ outcome: "invalid" });
    await expect(
      updateMenuPosition(
        { ...existing, menuPositionId: "missing" },
        { list: () => [], find: () => null, replace },
        recipePort,
      ),
    ).resolves.toEqual({ outcome: "not_found", menuPositionId: "missing" });
    expect(replace).not.toHaveBeenCalled();
  });
});

describe("Menu Position contracts", () => {
  const { customers, recipes } = fixtures();
  const position = buildMenuPositionSeed([menuRow(2)], customers, recipes).menuPositions[0];
  if (position === undefined) throw new Error("Expected a Menu Position fixture.");

  it("round trips list and update boundaries", () => {
    const snapshot = { menuPositions: [position], warnings: [] };
    expect(
      LIST_MENU_POSITIONS_CONTRACT.parseRequest(LIST_MENU_POSITIONS_CONTRACT.encodeRequest()),
    ).toEqual({ ok: true, value: undefined });
    expect(
      LIST_MENU_POSITIONS_CONTRACT.parseResponse(
        LIST_MENU_POSITIONS_CONTRACT.encodeResponse(snapshot),
      ),
    ).toEqual({ ok: true, value: snapshot });
    expect(
      UPDATE_MENU_POSITION_CONTRACT.parseRequest(
        UPDATE_MENU_POSITION_CONTRACT.encodeRequest({
          editSessionId: "test",
          sequence: 1,
          record: position,
        }),
      ),
    ).toEqual({ ok: true, value: { editSessionId: "test", sequence: 1, record: position } });
    const result = { outcome: "updated", menuPosition: position, warnings: [] } as const;
    expect(
      UPDATE_MENU_POSITION_CONTRACT.parseResponse(
        UPDATE_MENU_POSITION_CONTRACT.encodeResponse({
          outcome: "completed",
          sequence: 1,
          result: result,
        }),
      ),
    ).toEqual({ ok: true, value: { outcome: "completed", sequence: 1, result } });
  });

  it("rejects malformed syntax, primitive values, extra fields, and status mismatches", () => {
    const request = UPDATE_MENU_POSITION_CONTRACT.encodeRequest({
      editSessionId: "test",
      sequence: 1,
      record: position,
    });
    for (const invalid of [
      { ...request, method: "POST" },
      { ...request, headers: {} },
      { ...request, body: "{" },
      { ...request, body: "1" },
      { ...request, body: JSON.stringify({ ...position, extra: true }) },
    ])
      expect(UPDATE_MENU_POSITION_CONTRACT.parseRequest(invalid)).toMatchObject({ ok: false });
    const response = UPDATE_MENU_POSITION_CONTRACT.encodeResponse({
      outcome: "completed",
      sequence: 1,
      result: {
        outcome: "not_found",
        menuPositionId: "missing",
      },
    });
    expect(UPDATE_MENU_POSITION_CONTRACT.parseResponse({ ...response, status: 200 })).toMatchObject(
      { ok: false },
    );
    expect(
      LIST_MENU_POSITIONS_CONTRACT.parseResponse({
        status: 200,
        headers: response.headers,
        body: "{}",
      }),
    ).toMatchObject({ ok: false });
  });
});
