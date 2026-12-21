import type { RecipeCatalogSnapshot, ServicePreview, SoupMenuDraft } from "@lodya/core";

export function projectSoupOptions(service: ServicePreview, catalog: RecipeCatalogSnapshot) {
  return {
    lines: service.lines.map((line) => ({
      value: String(line.lineId),
      label: `${line.orderNumber} · ${line.sku} · line ${line.lineId}`,
    })),
    recipes: catalog.recipes.map((recipe) => ({
      value: recipe.sourceKey,
      label: `${recipe.englishName ?? recipe.chineseName ?? recipe.sourceKey} (${recipe.sourceKey})`,
    })),
  };
}

export function projectSoupDraft(draft: SoupMenuDraft) {
  return {
    warning: draft.issue !== null,
    cells: [
      draft.date,
      `${draft.recipient} (${draft.customerId})`,
      `Day ${draft.mealPlanDay}`,
      draft.week === null ? "" : `Week ${draft.week}`,
      "Soup",
      draft.portions === null ? "" : String(draft.portions),
      draft.recipe?.name ?? draft.issue ?? "",
    ],
  };
}
