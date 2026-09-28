import type { EditableSettings, EditableSettingsSnapshot, UpdateSettingsResult } from "@lodya/core";

export type SkuField = "freeTastingSkus" | "healthyMealSkus" | "oneDayTastingSkus";
export type DateField = "planningDateFrom" | "planningDateTo";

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

export function startEditableSettings(): Readonly<{
  state: EditableSettingsState;
  effects: readonly EditableSettingsEffect[];
}> {
  return { state: INITIAL_EDITABLE_SETTINGS_STATE, effects: [{ type: "load" }] };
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
