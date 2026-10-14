import type { EditableSettings } from "@lodya/core";
import { recordStatus, type RecordEdit } from "../../shared/editing/record-state.js";
import type { EditableCell } from "../../shared/presentation/editable-cell.js";
export type EditableSettingsViewModel = Readonly<{
  phase: "loading" | "ready" | "failed";
  rows: readonly Readonly<{ label: string; cell: EditableCell }>[];
}>;
export function projectEditableSettings(
  states: readonly RecordEdit<EditableSettings>[],
  phase: EditableSettingsViewModel["phase"] = "ready",
): EditableSettingsViewModel {
  const state = states[0];
  if (state === undefined) return { phase, rows: [] };
  const settings = state.record;
  const skuFields = [
    ["freeTastingSkus", "Free Tastings"],
    ["oneDayTastingSkus", "1-Day Tasting"],
    ["healthyMealSkus", "Healthy Meals"],
  ] as const;
  const dateFields = [
    ["planningDateFrom", "Planning date from"],
    ["planningDateTo", "Planning date to"],
  ] as const;
  return {
    phase,
    rows: [
      ...skuFields.map(([key, label]) => ({
        label,
        cell: {
          recordKey: "settings",
          key,
          label: `${label} SKUs`,
          value: settings[key].join("\n"),
          kind: "multiline" as const,
          status: recordStatus(state),
        },
      })),
      ...dateFields.map(([key, label]) => ({
        label,
        cell: {
          recordKey: "settings",
          key,
          label,
          value: settings[key],
          kind: "date" as const,
          required: true,
          status: recordStatus(state),
        },
      })),
    ],
  };
}
