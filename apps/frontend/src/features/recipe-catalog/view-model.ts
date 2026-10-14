import type { ComponentTextField, RecipeCatalogState } from "./controller.js";

export type { ComponentTextField } from "./controller.js";

export type RecipeComponentValues = Readonly<Record<ComponentTextField, string>>;

export type RecipeCatalogViewModel = Readonly<{
  rows: readonly Readonly<{
    recipeKey: string;
    chineseName: string;
    englishName: string;
    components: readonly RecipeComponentValues[];
    status: "ready" | "warning";
    warnings: Readonly<{
      chineseName: boolean;
      englishName: boolean;
    }>;
  }>[];
  draft: Readonly<{
    chineseName: string;
    englishName: string;
    components: readonly Readonly<{
      sourceRow: string;
      number: string;
      values: RecipeComponentValues;
    }>[];
  }> | null;
  phase: RecipeCatalogState["phase"];
  message: string;
}>;

function inputValue(value: string | null): string {
  return value ?? "";
}

function componentValues(
  component: Readonly<Record<ComponentTextField, string | null>>,
): RecipeComponentValues {
  return {
    chineseDishName: inputValue(component.chineseDishName),
    rawIngredient: inputValue(component.rawIngredient),
    rawAmount: inputValue(component.rawAmount),
    cookedIngredient: inputValue(component.cookedIngredient),
    cookedAmount: inputValue(component.cookedAmount),
    chineseNote: inputValue(component.chineseNote),
    englishDishName: inputValue(component.englishDishName),
    englishRawIngredient: inputValue(component.englishRawIngredient),
    englishAmount: inputValue(component.englishAmount),
    englishNote: inputValue(component.englishNote),
  };
}

export function projectRecipeCatalog(state: RecipeCatalogState): RecipeCatalogViewModel {
  const warningsByRecipe = new Map<string, { chineseName: boolean; englishName: boolean }>();
  for (const warning of state.catalog?.warnings ?? []) {
    const warnings = warningsByRecipe.get(warning.recipeKey) ?? {
      chineseName: false,
      englishName: false,
    };
    const field = warning.code === "MISSING_CHINESE_NAME" ? "chineseName" : "englishName";
    warnings[field] = true;
    warningsByRecipe.set(warning.recipeKey, warnings);
  }

  return {
    rows:
      state.catalog?.recipes.map((recipe) => {
        const warnings = warningsByRecipe.get(recipe.sourceKey) ?? {
          chineseName: false,
          englishName: false,
        };
        return {
          recipeKey: recipe.sourceKey,
          chineseName: inputValue(recipe.chineseName),
          englishName: inputValue(recipe.englishName),
          components: recipe.components.map((component) => ({
            ...componentValues(component),
            chineseDishName: inputValue(component.chineseDishName ?? recipe.chineseName),
            englishDishName: inputValue(component.englishDishName ?? recipe.englishName),
          })),
          status: warnings.chineseName || warnings.englishName ? "warning" : "ready",
          warnings,
        };
      }) ?? [],
    draft:
      state.draft === null
        ? null
        : {
            chineseName: inputValue(state.draft.chineseName),
            englishName: inputValue(state.draft.englishName),
            components: state.draft.components.map((component, index) => ({
              sourceRow: String(component.sourceRow),
              number: String(index + 1),
              values: componentValues(component),
            })),
          },
    phase: state.phase,
    message: state.message ?? "",
  };
}
