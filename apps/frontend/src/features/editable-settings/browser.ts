import { LOAD_SETTINGS_CONTRACT, UPDATE_SETTINGS_CONTRACT } from "@lodya/core";

import type { NetworkExecutor } from "../../adapters/http/fetch-executor.js";
import { createSaveExecutor } from "../../adapters/http/save-executor.js";
import {
  reduceEditableSettings,
  startEditableSettings,
  type DateField,
  type EditableSettingsAction,
  type EditableSettingsEffect,
  type SkuField,
} from "./controller.js";
import { renderEditableSettings } from "./view.js";
import { projectEditableSettings } from "./view-model.js";

/* v8 ignore start -- Playwright covers the browser DOM and network adapter. */
export async function mountEditableSettings(
  root: ParentNode,
  execute: NetworkExecutor,
): Promise<void> {
  const container = root.querySelector<HTMLElement>("#editable-settings-view");
  if (container === null) return;
  let state = startEditableSettings().state;
  const save = createSaveExecutor(execute);
  const render = () => {
    container.innerHTML = renderEditableSettings(projectEditableSettings(state));
    container.setAttribute("aria-busy", state.phase === "loading" ? "true" : "false");
  };
  const runEffects = async (effects: readonly EditableSettingsEffect[]) => {
    for (const effect of effects) {
      try {
        if (effect.type === "load")
          dispatch({ type: "loaded", snapshot: await execute(LOAD_SETTINGS_CONTRACT, undefined) });
        else {
          const ack = await save(UPDATE_SETTINGS_CONTRACT, effect.settings);
          if (ack.outcome === "completed") dispatch({ type: "saveCompleted", result: ack.result });
        }
      } catch {
        dispatch({ type: effect.type === "load" ? "loadFailed" : "saveFailed" });
      }
    }
  };
  const dispatch = (action: EditableSettingsAction, rerender = true) => {
    const transition = reduceEditableSettings(state, action);
    state = transition.state;
    if (rerender) render();
    void runEffects(transition.effects);
  };
  container.addEventListener("input", (event) => {
    const input = event.target as HTMLInputElement | HTMLTextAreaElement | null;
    const skuField = input?.dataset.skuField as SkuField | undefined;
    if (skuField !== undefined) {
      dispatch({ type: "skuChanged", field: skuField, value: input?.value ?? "" }, false);
      return;
    }
    const dateField = input?.dataset.dateField as DateField | undefined;
    if (dateField !== undefined) {
      dispatch({ type: "dateChanged", field: dateField, value: input?.value ?? "" }, false);
    }
  });
  container.addEventListener("submit", (event) => {
    const form = (event.target as Element | null)?.closest("[data-settings-form]");
    if (form === null) return;
    event.preventDefault();
    dispatch({ type: "saveRequested" });
  });
  const started = startEditableSettings();
  state = started.state;
  render();
  await runEffects(started.effects);
}
/* v8 ignore stop */
