import type {
  Recipe,
  RecipeCatalogSnapshot,
  RecipeComponent,
  UpdateRecipeResult,
} from "@lodya/core";

export type RecipeNameField = "chineseName" | "englishName";
export type ComponentTextField = Exclude<keyof RecipeComponent, "sourceRow">;

export type RecipeCatalogState = Readonly<{
  catalog: RecipeCatalogSnapshot | null;
  draft: Recipe | null;
  phase: "loading" | "ready" | "saving" | "failed";
  message: string | null;
}>;

export type RecipeCatalogAction =
  | Readonly<{ type: "loaded"; catalog: RecipeCatalogSnapshot }>
  | Readonly<{ type: "loadFailed" }>
  | Readonly<{ type: "selected"; recipeKey: string }>
  | Readonly<{ type: "recipeNameChanged"; field: RecipeNameField; value: string }>
  | Readonly<{
      type: "componentChanged";
      sourceRow: number;
      field: ComponentTextField;
      value: string;
    }>
  | Readonly<{ type: "saveRequested" }>
  | Readonly<{ type: "saveCompleted"; result: UpdateRecipeResult }>
  | Readonly<{ type: "saveFailed" }>;

export type RecipeCatalogEffect =
  | Readonly<{ type: "load" }>
  | Readonly<{ type: "save"; recipe: Recipe }>;

export type RecipeCatalogTransition = Readonly<{
  state: RecipeCatalogState;
  effects: readonly RecipeCatalogEffect[];
}>;

export const INITIAL_RECIPE_CATALOG_STATE: RecipeCatalogState = Object.freeze({
  catalog: null,
  draft: null,
  phase: "loading",
  message: null,
});

function textValue(value: string): string | null {
  return value.length === 0 ? null : value;
}

export function startRecipeCatalog(): RecipeCatalogTransition {
  return { state: INITIAL_RECIPE_CATALOG_STATE, effects: [{ type: "load" }] };
}

export function reduceRecipeCatalog(
  state: RecipeCatalogState,
  action: RecipeCatalogAction,
): RecipeCatalogTransition {
  if (action.type === "loaded") {
    return {
      state: { catalog: action.catalog, draft: null, phase: "ready", message: null },
      effects: [],
    };
  }
  if (action.type === "loadFailed") {
    return {
      state: { ...state, phase: "failed", message: "Unable to load Recipes." },
      effects: [],
    };
  }
  if (action.type === "selected") {
    const draft =
      state.catalog?.recipes.find(({ sourceKey }) => sourceKey === action.recipeKey) ?? null;
    return { state: { ...state, draft, message: null }, effects: [] };
  }
  if (action.type === "recipeNameChanged" && state.draft !== null) {
    return {
      state: {
        ...state,
        draft: { ...state.draft, [action.field]: textValue(action.value) },
        message: null,
      },
      effects: [],
    };
  }
  if (action.type === "componentChanged" && state.draft !== null) {
    return {
      state: {
        ...state,
        draft: {
          ...state.draft,
          components: state.draft.components.map((component) =>
            component.sourceRow === action.sourceRow
              ? { ...component, [action.field]: textValue(action.value) }
              : component,
          ),
        },
        message: null,
      },
      effects: [],
    };
  }
  if (action.type === "saveRequested" && state.draft !== null) {
    return {
      state: { ...state, phase: "saving", message: "Saving…" },
      effects: [{ type: "save", recipe: state.draft }],
    };
  }
  if (action.type === "saveCompleted") {
    if (action.result.outcome === "invalid") {
      return {
        state: {
          ...state,
          phase: "ready",
          message: action.result.diagnostics.map(({ message }) => message).join(" "),
        },
        effects: [],
      };
    }
    if (action.result.outcome === "not_found") {
      return {
        state: { ...state, phase: "ready", message: "The selected Recipe no longer exists." },
        effects: [],
      };
    }
    const updated = action.result;
    const catalog = state.catalog;
    return {
      state: {
        catalog:
          catalog === null
            ? null
            : {
                recipes: catalog.recipes.map((recipe) =>
                  recipe.sourceKey === updated.recipe.sourceKey ? updated.recipe : recipe,
                ),
                warnings: [
                  ...catalog.warnings.filter(
                    ({ recipeKey }) => recipeKey !== updated.recipe.sourceKey,
                  ),
                  ...updated.warnings,
                ],
              },
        draft: updated.recipe,
        phase: "ready",
        message: "Recipe saved.",
      },
      effects: [],
    };
  }
  if (action.type === "saveFailed") {
    return {
      state: { ...state, phase: "ready", message: "Unable to save Recipe." },
      effects: [],
    };
  }
  return { state, effects: [] };
}
