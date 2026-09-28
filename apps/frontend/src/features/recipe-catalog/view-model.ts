import type { ComponentTextField, RecipeCatalogState } from "./controller.js";

export type { ComponentTextField } from "./controller.js";

export type RecipeCatalogViewModel = Readonly<{
  rows: readonly Readonly<{
    recipeKey: string;
    sourceRow: string;
    chineseName: string;
    englishName: string;
    componentCount: string;
  }>[];
  warnings: readonly string[];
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
  return {
    rows:
      state.catalog?.recipes.map((recipe) => ({
        recipeKey: recipe.sourceKey,
        sourceRow: String(recipe.firstSourceRow),
        chineseName: display(recipe.chineseName),
        englishName: display(recipe.englishName),
        componentCount: String(recipe.components.length),
      })) ?? [],
    warnings: state.catalog?.warnings.map(({ message }) => message) ?? [],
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
