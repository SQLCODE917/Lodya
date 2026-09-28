import { describe, expect, it } from "vitest";

import type { MenuPosition, MenuPositionPort } from "./menu-assignments.js";
import {
  PRODUCTION_LIST_CONTRACT,
  deriveProductionList,
  isProductionListSnapshot,
} from "./production-list.js";
import type { RecipeCatalogPort } from "./recipe-catalog.js";
import type { Recipe } from "./recipe-seed.js";

const assignments = (
  monday: MenuPosition["assignments"]["monday"] = null,
): MenuPosition["assignments"] => ({
  monday,
  tuesday: null,
  wednesday: null,
  thursday: null,
  friday: null,
  saturday: null,
  sunday: null,
  nextMonday: null,
});

const position = (
  sourceRow: number,
  displayGroup: number,
  dishName: string,
  recipeSourceKey: string | null,
): MenuPosition => ({
  menuPositionId: `menu-position:${sourceRow}`,
  customerId: `customer:${sourceRow}`,
  customerDisplayName: `Customer ${sourceRow}`,
  sourceRow,
  position: 1,
  displayGroup,
  assignments: assignments({ planningDay: "monday", dishName, recipeSourceKey }),
});

const recipe = (values: Partial<Recipe> = {}): Recipe => ({
  sourceKey: "zh:Known",
  chineseName: "Known",
  englishName: "Known EN",
  firstSourceRow: 2,
  components: [
    {
      sourceRow: 3,
      chineseDishName: "Known",
      rawIngredient: "Second",
      rawAmount: null,
      cookedIngredient: null,
      cookedAmount: null,
      chineseNote: null,
      englishDishName: "Known EN",
      englishRawIngredient: "Second EN",
      englishAmount: null,
      englishNote: null,
    },
    {
      sourceRow: 2,
      chineseDishName: "Known",
      rawIngredient: "First",
      rawAmount: "1 unit",
      cookedIngredient: null,
      cookedAmount: null,
      chineseNote: null,
      englishDishName: "Known EN",
      englishRawIngredient: "First EN",
      englishAmount: "1 unit",
      englishNote: null,
    },
  ],
  ...values,
});

function ports(
  positions: readonly MenuPosition[],
  recipes: readonly Recipe[],
): readonly [MenuPositionPort, RecipeCatalogPort] {
  return [
    { list: () => positions, find: () => null, replace: () => undefined },
    { list: () => recipes, find: () => null, replace: () => undefined },
  ];
}

describe("Production List", () => {
  it("groups by dish and Display Group while counting the dish across the complete day", async () => {
    const [menuPositions, recipes] = ports(
      [
        position(5, 2, "Known", "zh:Known"),
        position(4, 1, "Other", null),
        position(3, 1, "Known", "zh:Known"),
        position(2, 1, "Known", "zh:Known"),
      ],
      [recipe()],
    );

    const snapshot = await deriveProductionList(menuPositions, recipes);

    expect(Object.keys(snapshot.lists)).toEqual([
      "monday",
      "tuesday",
      "wednesday",
      "thursday",
      "friday",
      "saturday",
      "sunday",
      "nextMonday",
    ]);
    expect(
      snapshot.lists.monday.map(({ displayGroup, dishName, quantity }) => ({
        displayGroup,
        dishName,
        quantity,
      })),
    ).toEqual([
      { displayGroup: 1, dishName: "Known", quantity: 3 },
      { displayGroup: 1, dishName: "Other", quantity: 1 },
      { displayGroup: 2, dishName: "Known", quantity: 3 },
    ]);
    expect(snapshot.lists.tuesday).toEqual([]);
  });

  it("joins bilingual Recipe components in Source Row order and reports optional gaps", async () => {
    const englishOnly = recipe({
      sourceKey: "en:English Only",
      chineseName: null,
      englishName: "English Only",
      components: [],
    });
    const missingEnglish = recipe({
      sourceKey: "zh:No English",
      chineseName: "No English",
      englishName: null,
      components: [],
    });
    const [menuPositions, recipes] = ports(
      [
        position(2, 1, "Known", "zh:Known"),
        position(3, 1, "Unknown", null),
        position(4, 1, "English Only", "en:English Only"),
        position(5, 1, "No English", "zh:No English"),
      ],
      [recipe(), englishOnly, missingEnglish],
    );

    const snapshot = await deriveProductionList(menuPositions, recipes);

    expect(snapshot.lists.monday[0]).toMatchObject({
      chinesePreparation: "First 1 unit, Second ",
      englishPreparation: "First EN 1 unit, Second EN ",
    });
    expect(snapshot.warnings.map(({ code, dishName }) => ({ code, dishName }))).toEqual([
      { code: "MISSING_RECIPE", dishName: "Unknown" },
      { code: "MISSING_CHINESE_NAME", dishName: "English Only" },
      { code: "MISSING_ENGLISH_NAME", dishName: "No English" },
    ]);
  });
});

describe("Production List contract", () => {
  it("round trips the complete Derived View", async () => {
    const [menuPositions, recipes] = ports([position(2, 1, "Known", "zh:Known")], [recipe()]);
    const snapshot = await deriveProductionList(menuPositions, recipes);
    expect(PRODUCTION_LIST_CONTRACT.parseRequest(PRODUCTION_LIST_CONTRACT.encodeRequest())).toEqual(
      {
        ok: true,
        value: undefined,
      },
    );
    expect(
      PRODUCTION_LIST_CONTRACT.parseResponse(PRODUCTION_LIST_CONTRACT.encodeResponse(snapshot)),
    ).toEqual({ ok: true, value: snapshot });
    expect(isProductionListSnapshot(snapshot)).toBe(true);
  });

  it("rejects malformed syntax, fields, and primitive values", () => {
    const request = PRODUCTION_LIST_CONTRACT.encodeRequest();
    for (const invalid of [
      { ...request, path: "/wrong" },
      { ...request, method: "POST" },
      { ...request, body: "x" },
    ]) {
      expect(PRODUCTION_LIST_CONTRACT.parseRequest(invalid)).toMatchObject({ ok: false });
    }
    const response = { status: 200, headers: { "content-type": "application/json" }, body: "{}" };
    for (const invalid of [
      { ...response, status: 500 },
      { ...response, headers: {} },
      { ...response, body: "{" },
      { ...response, body: "1" },
      { ...response, body: JSON.stringify({ lists: {}, warnings: [], extra: true }) },
    ]) {
      expect(PRODUCTION_LIST_CONTRACT.parseResponse(invalid)).toMatchObject({ ok: false });
    }
  });
});
