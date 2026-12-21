import type { RecipeCatalogSnapshot, ScheduleLine, SoupMenuDraft, SoupMenuPair } from "@lodya/core";

type SoupLine = Pick<ScheduleLine, "lineId" | "orderNumber" | "sku">;

export function projectSoupLines(lines: readonly SoupLine[]) {
  return lines.map((line) => ({
    value: String(line.lineId),
    label: `${line.orderNumber} · ${line.sku} · line ${line.lineId}`,
  }));
}

export function projectSoupOptions(lines: readonly SoupLine[], catalog: RecipeCatalogSnapshot) {
  return {
    lines: projectSoupLines(lines),
    recipes: catalog.recipes.map((recipe) => ({
      value: recipe.sourceKey,
      label: `${recipe.englishName ?? recipe.chineseName ?? recipe.sourceKey} (${recipe.sourceKey})`,
    })),
  };
}

export function projectSoupDraft(draft: SoupMenuDraft, showRecipeKey = false) {
  return {
    warning: draft.issue !== null,
    cells: [
      draft.date,
      `${draft.recipient} (${draft.customerId})`,
      `Day ${draft.mealPlanDay}`,
      draft.week === null ? "" : `Week ${draft.week}`,
      "Soup",
      draft.portions === null ? "" : String(draft.portions),
      draft.recipe === null
        ? (draft.issue ?? "")
        : showRecipeKey
          ? `${draft.recipe.name} (${draft.recipe.key})`
          : draft.recipe.name,
    ],
  };
}

export function projectSoupTotals(totals: SoupMenuPair["totals"]) {
  return totals.map(({ recipe, portions }) => [`${recipe.name} (${recipe.key})`, String(portions)]);
}
