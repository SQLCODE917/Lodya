import { jsonExchange } from "./network-contract.js";
import { validServiceDate } from "./service-scheduling.js";
import type {
  SoupMenuDraft,
  SoupMenuPairQuery,
  SoupMenuQuery,
  SoupMenuResponse,
} from "./soup-menu-preview.js";

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function positiveInteger(value: unknown): boolean {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0;
}

function recipeKeys(value: unknown): boolean {
  return Array.isArray(value) && value.every((key) => typeof key === "string" && key.length > 0);
}

function recipientFields(value: Record<string, unknown>): boolean {
  return (
    positiveInteger(value.lineId) &&
    (value.weekTwoStart === null || typeof value.weekTwoStart === "string") &&
    typeof value.weekOneConfirmed === "boolean" &&
    (value.portions === null || typeof value.portions === "number")
  );
}

function recipient(value: unknown): boolean {
  return record(value) && Object.keys(value).length === 4 && recipientFields(value);
}

function isQuery(value: unknown): value is SoupMenuQuery | SoupMenuPairQuery {
  if (
    !record(value) ||
    typeof value.date !== "string" ||
    !recipeKeys(value.weekOneRecipeKeys) ||
    !recipeKeys(value.weekTwoRecipeKeys)
  )
    return false;
  return (
    (Object.keys(value).length === 7 && recipientFields(value)) ||
    (Object.keys(value).length === 5 && recipient(value.first) && recipient(value.second))
  );
}

export function isSoupMenuPairQuery(value: unknown): value is SoupMenuPairQuery {
  return isQuery(value) && "first" in value;
}

function recipe(value: unknown): boolean {
  return (
    record(value) &&
    Object.keys(value).length === 2 &&
    typeof value.key === "string" &&
    typeof value.name === "string"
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
    (value.recipe === null || recipe(value.recipe)) &&
    (value.issue === null || typeof value.issue === "string")
  );
}

function portionTotal(value: unknown): boolean {
  return (
    record(value) &&
    Object.keys(value).length === 2 &&
    recipe(value.recipe) &&
    positiveInteger(value.portions)
  );
}

function isResult(value: unknown): value is SoupMenuResponse {
  if (record(value) && value.outcome === "pair") {
    return (
      ((Object.keys(value).length === 3 && !Object.hasOwn(value, "approval")) ||
        (Object.keys(value).length === 4 &&
          typeof value.approval === "string" &&
          value.approval.length > 0)) &&
      Array.isArray(value.drafts) &&
      value.drafts.length === 2 &&
      value.drafts.every(isDraft) &&
      Array.isArray(value.totals) &&
      value.totals.length <= 2 &&
      value.totals.every(portionTotal)
    );
  }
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
