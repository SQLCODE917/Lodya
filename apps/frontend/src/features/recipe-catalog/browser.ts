import { LIST_RECIPES_CONTRACT, UPDATE_RECIPE_CONTRACT } from "@lodya/core";

import type { NetworkExecutor } from "../../adapters/http/fetch-executor.js";
import { createSaveExecutor } from "../../adapters/http/save-executor.js";
import {
  reduceRecipeCatalog,
  startRecipeCatalog,
  type ComponentTextField,
  type RecipeCatalogAction,
  type RecipeCatalogEffect,
  type RecipeNameField,
} from "./controller.js";
import { renderRecipeCatalog } from "./view.js";
import { projectRecipeCatalog } from "./view-model.js";

/* v8 ignore start -- Playwright covers the browser DOM and network adapter. */
export async function mountRecipeCatalog(
  root: ParentNode,
  execute: NetworkExecutor,
): Promise<void> {
  const container = root.querySelector<HTMLElement>("#recipe-catalog-view");
  if (container === null) return;
  let state = startRecipeCatalog().state;
  const save = createSaveExecutor(execute);

  const render = () => {
    container.innerHTML = renderRecipeCatalog(projectRecipeCatalog(state));
    container.setAttribute("aria-busy", state.phase === "loading" ? "true" : "false");
  };
  const runEffects = async (effects: readonly RecipeCatalogEffect[]) => {
    for (const effect of effects) {
      try {
        if (effect.type === "load")
          dispatch({ type: "loaded", catalog: await execute(LIST_RECIPES_CONTRACT, undefined) });
        else {
          const ack = await save(UPDATE_RECIPE_CONTRACT, effect.recipe);
          if (ack.outcome === "completed") dispatch({ type: "saveCompleted", result: ack.result });
        }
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
