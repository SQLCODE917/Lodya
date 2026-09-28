import { PLANNING_DAYS, type PlanningDay } from "./customer-days.js";
import type { MenuPositionPort } from "./menu-assignments.js";
import {
  contractFailure,
  parseResponseStatus,
  type ContractParseResult,
  type FirstPartyNetworkContract,
} from "./network-contract.js";
import type { RecipeCatalogPort } from "./recipe-catalog.js";
import type { Recipe, RecipeComponent } from "./recipe-seed.js";

export type ProductionListRow = Readonly<{
  planningDay: PlanningDay;
  displayGroup: number;
  firstSourceRow: number;
  dishName: string;
  quantity: number;
  recipeSourceKey: string | null;
  englishName: string | null;
  chinesePreparation: string;
  englishPreparation: string;
}>;

export type ProductionListWarning = Readonly<{
  code: "MISSING_RECIPE" | "MISSING_CHINESE_NAME" | "MISSING_ENGLISH_NAME";
  planningDay: PlanningDay;
  displayGroup: number;
  dishName: string;
  message: string;
}>;

export type ProductionListSnapshot = Readonly<{
  lists: Readonly<Record<PlanningDay, readonly ProductionListRow[]>>;
  warnings: readonly ProductionListWarning[];
}>;

function preparation(
  components: readonly RecipeComponent[],
  ingredient: "rawIngredient" | "englishRawIngredient",
  amount: "rawAmount" | "englishAmount",
): string {
  return [...components]
    .sort((left, right) => left.sourceRow - right.sourceRow)
    .map((component) => `${component[ingredient] ?? ""} ${component[amount] ?? ""}`)
    .join(", ");
}

function warningsFor(
  row: ProductionListRow,
  recipe: Recipe | null,
): readonly ProductionListWarning[] {
  if (recipe === null) {
    return [
      {
        code: "MISSING_RECIPE",
        planningDay: row.planningDay,
        displayGroup: row.displayGroup,
        dishName: row.dishName,
        message: "The dish has no exact Recipe relationship.",
      },
    ];
  }
  const warnings: ProductionListWarning[] = [];
  if (recipe.chineseName === null) {
    warnings.push({
      code: "MISSING_CHINESE_NAME",
      planningDay: row.planningDay,
      displayGroup: row.displayGroup,
      dishName: row.dishName,
      message: "The linked Recipe has no Chinese name.",
    });
  }
  if (recipe.englishName === null) {
    warnings.push({
      code: "MISSING_ENGLISH_NAME",
      planningDay: row.planningDay,
      displayGroup: row.displayGroup,
      dishName: row.dishName,
      message: "The linked Recipe has no English name.",
    });
  }
  return warnings;
}

export async function deriveProductionList(
  menuPositionsPort: MenuPositionPort,
  recipesPort: RecipeCatalogPort,
): Promise<ProductionListSnapshot> {
  const positions = [...(await menuPositionsPort.list())].sort(
    (left, right) => left.sourceRow - right.sourceRow,
  );
  const recipes = await recipesPort.list();
  const recipeByKey = new Map(recipes.map((recipe) => [recipe.sourceKey, recipe]));
  const warnings: ProductionListWarning[] = [];
  const lists = Object.fromEntries(
    PLANNING_DAYS.map((planningDay) => {
      const occurrences = positions.flatMap((position) => {
        const assignment = position.assignments[planningDay];
        return assignment === null
          ? []
          : [
              {
                dishName: assignment.dishName,
                displayGroup: position.displayGroup,
                sourceRow: position.sourceRow,
                recipeSourceKey: assignment.recipeSourceKey,
              },
            ];
      });
      const quantityByDish = new Map<string, number>();
      for (const occurrence of occurrences) {
        quantityByDish.set(occurrence.dishName, (quantityByDish.get(occurrence.dishName) ?? 0) + 1);
      }
      const grouped = new Map<string, (typeof occurrences)[number]>();
      for (const occurrence of occurrences) {
        const key = `${occurrence.displayGroup}\u0000${occurrence.dishName}`;
        if (!grouped.has(key)) grouped.set(key, occurrence);
      }
      const rows = [...grouped.values()]
        .sort(
          (left, right) =>
            left.displayGroup - right.displayGroup || left.sourceRow - right.sourceRow,
        )
        .map((occurrence): ProductionListRow => {
          const recipe =
            occurrence.recipeSourceKey === null
              ? null
              : (recipeByKey.get(occurrence.recipeSourceKey) ?? null);
          const row: ProductionListRow = {
            planningDay,
            displayGroup: occurrence.displayGroup,
            firstSourceRow: occurrence.sourceRow,
            dishName: occurrence.dishName,
            quantity: quantityByDish.get(occurrence.dishName) ?? 0,
            recipeSourceKey: recipe?.sourceKey ?? null,
            englishName: recipe?.englishName ?? null,
            chinesePreparation:
              recipe === null ? "" : preparation(recipe.components, "rawIngredient", "rawAmount"),
            englishPreparation:
              recipe === null
                ? ""
                : preparation(recipe.components, "englishRawIngredient", "englishAmount"),
          };
          warnings.push(...warningsFor(row, recipe));
          return row;
        });
      return [planningDay, rows];
    }),
  ) as unknown as ProductionListSnapshot["lists"];
  return { lists, warnings };
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function exact(value: Record<string, unknown>, keys: readonly string[]): boolean {
  const actual = Object.keys(value).sort();
  const expected = [...keys].sort();
  return actual.length === expected.length && actual.every((key, index) => key === expected[index]);
}

function isRow(value: unknown, day: PlanningDay): value is ProductionListRow {
  return (
    record(value) &&
    exact(value, [
      "planningDay",
      "displayGroup",
      "firstSourceRow",
      "dishName",
      "quantity",
      "recipeSourceKey",
      "englishName",
      "chinesePreparation",
      "englishPreparation",
    ]) &&
    value.planningDay === day &&
    Number.isInteger(value.displayGroup) &&
    Number(value.displayGroup) > 0 &&
    Number.isInteger(value.firstSourceRow) &&
    Number(value.firstSourceRow) >= 2 &&
    typeof value.dishName === "string" &&
    value.dishName.length > 0 &&
    Number.isInteger(value.quantity) &&
    Number(value.quantity) > 0 &&
    (value.recipeSourceKey === null || typeof value.recipeSourceKey === "string") &&
    (value.englishName === null || typeof value.englishName === "string") &&
    typeof value.chinesePreparation === "string" &&
    typeof value.englishPreparation === "string"
  );
}

function isWarning(value: unknown): value is ProductionListWarning {
  return (
    record(value) &&
    exact(value, ["code", "planningDay", "displayGroup", "dishName", "message"]) &&
    ["MISSING_RECIPE", "MISSING_CHINESE_NAME", "MISSING_ENGLISH_NAME"].includes(
      String(value.code),
    ) &&
    PLANNING_DAYS.includes(value.planningDay as PlanningDay) &&
    Number.isInteger(value.displayGroup) &&
    Number(value.displayGroup) > 0 &&
    typeof value.dishName === "string" &&
    typeof value.message === "string"
  );
}

export function isProductionListSnapshot(value: unknown): value is ProductionListSnapshot {
  if (!record(value) || !exact(value, ["lists", "warnings"]) || !record(value.lists)) return false;
  const lists = value.lists;
  return (
    exact(lists, PLANNING_DAYS) &&
    PLANNING_DAYS.every(
      (day) => Array.isArray(lists[day]) && lists[day].every((row) => isRow(row, day)),
    ) &&
    Array.isArray(value.warnings) &&
    value.warnings.every(isWarning)
  );
}

function parse(body: string): ContractParseResult<unknown> {
  try {
    return { ok: true, value: JSON.parse(body) as unknown };
  } catch {
    return contractFailure("INVALID_JSON", "The Production List response must be valid JSON.");
  }
}

function jsonType(headers: Readonly<Record<string, string>>): boolean {
  return Object.entries(headers).some(
    ([key, value]) =>
      key.toLowerCase() === "content-type" && value.toLowerCase().startsWith("application/json"),
  );
}

const PATH = "/api/production-list";
export const PRODUCTION_LIST_CONTRACT: FirstPartyNetworkContract<void, ProductionListSnapshot> =
  Object.freeze({
    method: "GET",
    path: PATH,
    allowedMethods: Object.freeze(["GET", "HEAD"]),
    encodeRequest: () => ({
      method: "GET",
      path: PATH,
      headers: { accept: "application/json" },
      body: "",
    }),
    parseRequest(request) {
      if (request.path !== PATH)
        return contractFailure("ROUTE_NOT_FOUND", "The Production List path is invalid.");
      if (!this.allowedMethods.includes(request.method))
        return contractFailure("METHOD_NOT_ALLOWED", "The Production List method is invalid.");
      if (request.body)
        return contractFailure("BODY_NOT_ALLOWED", "The Production List body must be empty.");
      return { ok: true, value: undefined };
    },
    encodeResponse: (value) => ({
      status: 200,
      headers: { "content-type": "application/json; charset=utf-8" },
      body: `${JSON.stringify(value)}\n`,
    }),
    parseResponse(response) {
      const status = parseResponseStatus(response, [200]);
      if (!status.ok) return status;
      if (!jsonType(response.headers))
        return contractFailure("INVALID_RESPONSE", "The Production List response is invalid.");
      const parsed = parse(response.body);
      if (!parsed.ok) return parsed;
      return isProductionListSnapshot(parsed.value)
        ? { ok: true, value: parsed.value }
        : contractFailure("INVALID_RESPONSE", "The Production List body has an invalid shape.");
    },
  });
