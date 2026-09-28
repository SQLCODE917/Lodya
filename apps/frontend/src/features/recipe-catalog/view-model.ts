import type { ComponentTextField, RecipeCatalogState } from "./controller.js";

export type { ComponentTextField } from "./controller.js";

export type RecipeCatalogViewModel = Readonly<{
  rows: readonly Readonly<{
    recipeKey: string;
    sourceRow: string;
    chineseName: string;
    englishName: string;
    componentCount: string;
    status: "ready" | "warning";
    warnings: Readonly<{
      chineseName: boolean;
      englishName: boolean;
    }>;
  }>[];
  draft: Readonly<{
    firstSourceRow: string;
    chineseName: string;
    englishName: string;
    components: readonly Readonly<{
      sourceRow: string;
      values: Readonly<Record<ComponentTextField, string>>;
    }>[];
  }> | null;
  phase: RecipeCatalogState["phase"];
  message: string;
}>;

function display(value: string | null): string {
  return value ?? "—";
}

function inputValue(value: string | null): string {
  return value ?? "";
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
          sourceRow: String(recipe.firstSourceRow),
          chineseName: display(recipe.chineseName),
          englishName: display(recipe.englishName),
          componentCount: String(recipe.components.length),
          status: warnings.chineseName || warnings.englishName ? "warning" : "ready",
          warnings,
        };
      }) ?? [],
    draft:
      state.draft === null
        ? null
        : {
            firstSourceRow: String(state.draft.firstSourceRow),
            chineseName: inputValue(state.draft.chineseName),
            englishName: inputValue(state.draft.englishName),
            components: state.draft.components.map((component) => ({
              sourceRow: String(component.sourceRow),
              values: {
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
              },
            })),
          },
    phase: state.phase,
    message: state.message ?? "",
  };
}
