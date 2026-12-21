import type { EditableSettings } from "@lodya/core";
import { recordStatus, type RecordEdit } from "../../shared/editing/record-state.js";
import type { EditableCell } from "../../shared/presentation/editable-cell.js";
export type EditableSettingsViewModel = Readonly<{
  phase: "loading" | "ready" | "failed";
  tasting?: readonly { label: string; sku: string }[];
  rows: readonly Readonly<{ label: string; cell: EditableCell }>[];
}>;
export function projectEditableSettings(
  states: readonly RecordEdit<EditableSettings>[],
  phase: EditableSettingsViewModel["phase"] = "ready",
): EditableSettingsViewModel {
  const state = states[0];
  if (state === undefined) return { phase, rows: [] };
  const settings = state.record;
  return {
    phase,
    tasting: [
      { label: "Free Tasting SKU", sku: settings.freeTastingSkus[0] ?? "" },
      { label: "1-Day Tasting SKU", sku: settings.oneDayTastingSkus[0] ?? "" },
    ],
    rows: [
      {
        label: "Healthy Meal SKUs",
        cell: {
          recordKey: "settings",
          key: "healthyMealSkus",
          label: "Healthy Meal SKUs",
          value: settings.healthyMealSkus.join("\n"),
          kind: "multiline",
          status: recordStatus(state),
        },
      },
    ],
  };
}
