import type {
  Recipe,
  RecipeCatalogSnapshot,
  RecipeComponent,
  UpdateRecipeResult,
} from "@lodya/core";
import { LIST_RECIPES_CONTRACT, UPDATE_RECIPE_CONTRACT } from "@lodya/core";

import type { NetworkExecutor } from "./network.js";

type RecipeNameField = "chineseName" | "englishName";
type ComponentTextField = Exclude<keyof RecipeComponent, "sourceRow">;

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

export type RecipeCatalogViewModel = Readonly<{
  rows: readonly Readonly<{
    recipeKey: string;
    sourceRow: string;
    chineseName: string;
    englishName: string;
    componentCount: string;
  }>[];
  warnings: readonly string[];
  draft: Recipe | null;
  phase: RecipeCatalogState["phase"];
  message: string | null;
}>;

function display(value: string | null): string {
  return value ?? "—";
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
    draft: state.draft,
    phase: state.phase,
    message: state.message,
  };
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function inputValue(value: string | null): string {
  return escapeHtml(value ?? "");
}

const COMPONENT_COLUMNS = [
  ["chineseDishName", "Chinese dish"],
  ["rawIngredient", "Raw ingredient"],
  ["rawAmount", "Raw amount"],
  ["cookedIngredient", "Cooked ingredient"],
  ["cookedAmount", "Cooked amount"],
  ["chineseNote", "Chinese note"],
  ["englishDishName", "English dish"],
  ["englishRawIngredient", "English raw ingredient"],
  ["englishAmount", "English amount"],
  ["englishNote", "English note"],
] as const satisfies readonly (readonly [ComponentTextField, string])[];

function renderEditor(recipe: Recipe, saving: boolean): string {
  const componentHeadings = COMPONENT_COLUMNS.map(
    ([, label]) => `<th scope="col">${label}</th>`,
  ).join("");
  const componentRows = recipe.components
    .map(
      (component) => `<tr>
        <th scope="row">${component.sourceRow}</th>
        ${COMPONENT_COLUMNS.map(
          ([field, label]) => `<td><input
            aria-label="${escapeHtml(label)} row ${component.sourceRow}"
            data-component-field="${field}"
            data-source-row="${component.sourceRow}"
            value="${inputValue(component[field])}"
          ></td>`,
        ).join("")}
      </tr>`,
    )
    .join("");
  return `<form data-recipe-form>
    <fieldset ${saving ? "disabled" : ""}>
      <legend>Edit Recipe from source row ${recipe.firstSourceRow}</legend>
      <label>Chinese name
        <input data-recipe-field="chineseName" value="${inputValue(recipe.chineseName)}">
      </label>
      <label>English name
        <input data-recipe-field="englishName" value="${inputValue(recipe.englishName)}">
      </label>
      <figure data-table-scroll>
        <table>
          <caption>Recipe Components</caption>
          <thead><tr><th scope="col">Source row</th>${componentHeadings}</tr></thead>
          <tbody>${componentRows}</tbody>
        </table>
      </figure>
      <button type="submit">Save Recipe</button>
    </fieldset>
  </form>`;
}

export function renderRecipeCatalog(viewModel: RecipeCatalogViewModel): string {
  const rows = viewModel.rows
    .map(
      (row) => `<tr>
        <td>${escapeHtml(row.sourceRow)}</td>
        <td>${escapeHtml(row.chineseName)}</td>
        <td>${escapeHtml(row.englishName)}</td>
        <td>${escapeHtml(row.componentCount)}</td>
        <td><button type="button" data-recipe-key="${escapeHtml(row.recipeKey)}">Edit ${escapeHtml(row.englishName === "—" ? row.chineseName : row.englishName)}</button></td>
      </tr>`,
    )
    .join("");
  const warnings = viewModel.warnings.map((warning) => `<li>${escapeHtml(warning)}</li>`).join("");
  const message = viewModel.message === null ? "" : escapeHtml(viewModel.message);
  return `<aside data-diagnostics aria-live="polite">
      <p data-recipe-message>${message}</p>
      ${warnings.length === 0 ? "" : `<h3>Recipe warnings</h3><ul>${warnings}</ul>`}
    </aside>
    <figure data-table-scroll>
      <table>
        <caption>Recipes in Workbook source order</caption>
        <thead><tr>
          <th scope="col">Source row</th>
          <th scope="col">Chinese name</th>
          <th scope="col">English name</th>
          <th scope="col">Components</th>
          <th scope="col">Action</th>
        </tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </figure>
    ${viewModel.draft === null ? "<p>Select a Recipe to edit it.</p>" : renderEditor(viewModel.draft, viewModel.phase === "saving")}`;
}

/* v8 ignore start -- Playwright covers the browser DOM and network adapter. */
export async function mountRecipeCatalog(
  root: ParentNode,
  execute: NetworkExecutor,
): Promise<void> {
  const container = root.querySelector<HTMLElement>("#recipe-catalog-view");
  if (container === null) return;
  let state = INITIAL_RECIPE_CATALOG_STATE;

  const render = () => {
    container.innerHTML = renderRecipeCatalog(projectRecipeCatalog(state));
    container.setAttribute("aria-busy", state.phase === "loading" ? "true" : "false");
  };
  const runEffects = async (effects: readonly RecipeCatalogEffect[]) => {
    for (const effect of effects) {
      try {
        const action: RecipeCatalogAction =
          effect.type === "load"
            ? { type: "loaded", catalog: await execute(LIST_RECIPES_CONTRACT, undefined) }
            : {
                type: "saveCompleted",
                result: await execute(UPDATE_RECIPE_CONTRACT, effect.recipe),
              };
        dispatch(action);
      } catch {
        dispatch({ type: effect.type === "load" ? "loadFailed" : "saveFailed" });
      }
    }
  };
  const dispatch = (action: RecipeCatalogAction, rerender = true) => {
    const transition = reduceRecipeCatalog(state, action);
    state = transition.state;
    if (rerender) render();
    void runEffects(transition.effects);
  };

  container.addEventListener("click", (event) => {
    const target = event.target as Element | null;
    const button = target?.closest<HTMLElement>("[data-recipe-key]");
    const recipeKey = button?.dataset.recipeKey;
    if (recipeKey !== undefined) dispatch({ type: "selected", recipeKey });
  });
  container.addEventListener("input", (event) => {
    const input = event.target as HTMLInputElement | null;
    const recipeField = input?.dataset.recipeField as RecipeNameField | undefined;
    if (recipeField !== undefined) {
      dispatch({ type: "recipeNameChanged", field: recipeField, value: input?.value ?? "" }, false);
      return;
    }
    const componentField = input?.dataset.componentField as ComponentTextField | undefined;
    const sourceRow = Number(input?.dataset.sourceRow);
    if (componentField !== undefined && Number.isInteger(sourceRow)) {
      dispatch(
        { type: "componentChanged", sourceRow, field: componentField, value: input?.value ?? "" },
        false,
      );
    }
  });
  container.addEventListener("submit", (event) => {
    const form = (event.target as Element | null)?.closest("[data-recipe-form]");
    if (form === null) return;
    event.preventDefault();
    dispatch({ type: "saveRequested" });
  });

  const started = startRecipeCatalog();
  state = started.state;
  render();
  await runEffects(started.effects);
}
/* v8 ignore stop */
