import {
  LOAD_SETTINGS_CONTRACT,
  UPDATE_SETTINGS_CONTRACT,
  type EditableSettings,
  type EditableSettingsSnapshot,
  type UpdateSettingsResult,
} from "@lodya/core";

import type { NetworkExecutor } from "./network.js";
import { escapeHtml, renderTableFrame } from "./table-ui.js";

type SkuField = "freeTastingSkus" | "healthyMealSkus" | "oneDayTastingSkus";
type DateField = "planningDateFrom" | "planningDateTo";

export type EditableSettingsState = Readonly<{
  stored: EditableSettings | null;
  draft: EditableSettings | null;
  phase: "loading" | "empty" | "ready" | "saving" | "failed";
  message: string | null;
}>;

export type EditableSettingsAction =
  | Readonly<{ type: "loaded"; snapshot: EditableSettingsSnapshot }>
  | Readonly<{ type: "loadFailed" }>
  | Readonly<{ type: "skuChanged"; field: SkuField; value: string }>
  | Readonly<{ type: "dateChanged"; field: DateField; value: string }>
  | Readonly<{ type: "saveRequested" }>
  | Readonly<{ type: "saveCompleted"; result: UpdateSettingsResult }>
  | Readonly<{ type: "saveFailed" }>;

export type EditableSettingsEffect =
  | Readonly<{ type: "load" }>
  | Readonly<{ type: "save"; settings: EditableSettings }>;

export const INITIAL_EDITABLE_SETTINGS_STATE: EditableSettingsState = Object.freeze({
  stored: null,
  draft: null,
  phase: "loading",
  message: null,
});

export function startEditableSettings() {
  return { state: INITIAL_EDITABLE_SETTINGS_STATE, effects: [{ type: "load" }] } as const;
}

function lines(value: string): readonly string[] {
  return value.length === 0 ? [] : value.replaceAll("\r", "").split("\n");
}

export function reduceEditableSettings(
  state: EditableSettingsState,
  action: EditableSettingsAction,
): Readonly<{ state: EditableSettingsState; effects: readonly EditableSettingsEffect[] }> {
  if (action.type === "loaded") {
    if (action.snapshot.state === "empty") {
      return {
        state: { stored: null, draft: null, phase: "empty", message: null },
        effects: [],
      };
    }
    return {
      state: {
        stored: action.snapshot.settings,
        draft: action.snapshot.settings,
        phase: "ready",
        message: null,
      },
      effects: [],
    };
  }
  if (action.type === "loadFailed") {
    return {
      state: { ...state, phase: "failed", message: "Unable to load Editable Settings." },
      effects: [],
    };
  }
  if (action.type === "skuChanged" && state.draft !== null) {
    return {
      state: {
        ...state,
        draft: { ...state.draft, [action.field]: lines(action.value) },
        message: null,
      },
      effects: [],
    };
  }
  if (action.type === "dateChanged" && state.draft !== null) {
    return {
      state: { ...state, draft: { ...state.draft, [action.field]: action.value }, message: null },
      effects: [],
    };
  }
  if (action.type === "saveRequested" && state.draft !== null) {
    return {
      state: { ...state, phase: "saving", message: "Saving…" },
      effects: [{ type: "save", settings: state.draft }],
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
    return {
      state: {
        stored: action.result.settings,
        draft: action.result.settings,
        phase: "ready",
        message: "Editable Settings saved.",
      },
      effects: [],
    };
  }
  if (action.type === "saveFailed") {
    return {
      state: { ...state, phase: "ready", message: "Unable to save Editable Settings." },
      effects: [],
    };
  }
  return { state, effects: [] };
}

function textarea(label: string, field: SkuField, values: readonly string[]): string {
  return `<textarea aria-label="${escapeHtml(label)}" data-sku-field="${field}" rows="5">${escapeHtml(values.join("\n"))}</textarea>`;
}

export function renderEditableSettings(state: EditableSettingsState): string {
  if (state.phase === "empty") {
    return '<p role="status" data-empty-state>No Editable Settings are available.</p>';
  }
  if (state.draft === null) {
    return `<p data-settings-message aria-live="polite">${escapeHtml(state.message ?? "Loading Editable Settings…")}</p>`;
  }
  const rows = [
    `<tr><th scope="row">Free Tastings</th><td>${textarea("Free Tastings SKUs", "freeTastingSkus", state.draft.freeTastingSkus)}</td></tr>`,
    `<tr><th scope="row">1-Day Tasting</th><td>${textarea("1-Day Tasting SKUs", "oneDayTastingSkus", state.draft.oneDayTastingSkus)}</td></tr>`,
    `<tr><th scope="row">Healthy Meals</th><td>${textarea("Healthy Meals SKUs", "healthyMealSkus", state.draft.healthyMealSkus)}</td></tr>`,
  ];
  return `<p data-settings-message aria-live="polite">${escapeHtml(state.message ?? "")}</p>
    <form data-settings-form>
      <fieldset ${state.phase === "saving" ? "disabled" : ""}>
        <legend>Edit Workbook settings</legend>
        ${renderTableFrame({ caption: "SKU filters", headings: ["Filter", "SKUs, one per line"], rows })}
        <label>Planning date from
          <input type="date" required data-date-field="planningDateFrom" value="${escapeHtml(state.draft.planningDateFrom)}">
        </label>
        <label>Planning date to
          <input type="date" required data-date-field="planningDateTo" value="${escapeHtml(state.draft.planningDateTo)}">
        </label>
        <button type="submit">Save Editable Settings</button>
      </fieldset>
    </form>`;
}

/* v8 ignore start -- Playwright covers the browser DOM and network adapter. */
export async function mountEditableSettings(
  root: ParentNode,
  execute: NetworkExecutor,
): Promise<void> {
  const container = root.querySelector<HTMLElement>("#editable-settings-view");
  if (container === null) return;
  let state = INITIAL_EDITABLE_SETTINGS_STATE;
  const render = () => {
    container.innerHTML = renderEditableSettings(state);
    container.setAttribute("aria-busy", state.phase === "loading" ? "true" : "false");
  };
  const runEffects = async (effects: readonly EditableSettingsEffect[]) => {
    for (const effect of effects) {
      try {
        dispatch(
          effect.type === "load"
            ? { type: "loaded", snapshot: await execute(LOAD_SETTINGS_CONTRACT, undefined) }
            : {
                type: "saveCompleted",
                result: await execute(UPDATE_SETTINGS_CONTRACT, effect.settings),
              },
        );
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
