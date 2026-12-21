import { jsonExchange } from "./network-contract.js";
import { validServiceDate } from "./service-scheduling.js";
import type { SoupMenuDraft, SoupMenuQuery, SoupMenuResult } from "./soup-menu-preview.js";

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function positiveInteger(value: unknown): boolean {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0;
}

function recipeKeys(value: unknown): boolean {
  return Array.isArray(value) && value.every((key) => typeof key === "string" && key.length > 0);
}

function isQuery(value: unknown): value is SoupMenuQuery {
  return (
    record(value) &&
    Object.keys(value).length === 7 &&
    positiveInteger(value.lineId) &&
    typeof value.date === "string" &&
    (value.weekTwoStart === null || typeof value.weekTwoStart === "string") &&
    typeof value.weekOneConfirmed === "boolean" &&
    (value.portions === null || typeof value.portions === "number") &&
    recipeKeys(value.weekOneRecipeKeys) &&
    recipeKeys(value.weekTwoRecipeKeys)
  );
}

function isDraft(value: unknown): value is SoupMenuDraft {
  return (
    record(value) &&
    Object.keys(value).length === 8 &&
    typeof value.date === "string" &&
    validServiceDate(value.date) &&
    typeof value.customerId === "string" &&
    typeof value.recipient === "string" &&
    positiveInteger(value.mealPlanDay) &&
    (value.week === null || value.week === 1 || value.week === 2) &&
    (value.portions === null || positiveInteger(value.portions)) &&
    (value.recipe === null ||
      (record(value.recipe) &&
        Object.keys(value.recipe).length === 2 &&
        typeof value.recipe.key === "string" &&
        typeof value.recipe.name === "string")) &&
    (value.issue === null || typeof value.issue === "string")
  );
}

function isResult(value: unknown): value is SoupMenuResult {
  return (
    record(value) &&
    Object.keys(value).length === 2 &&
    ((value.outcome === "ready" && isDraft(value.draft)) ||
      (value.outcome === "rejected" && typeof value.reason === "string"))
  );
}

export const SOUP_MENU_PREVIEW_CONTRACT = jsonExchange(
  "POST",
  "/api/soup-menu-preview",
  "Soup menu preview",
  isQuery,
  isResult,
);
