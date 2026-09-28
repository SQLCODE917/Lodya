import type { EditableSettingsState, SkuField } from "./controller.js";

export type EditableSettingsViewModel = Readonly<{
  phase: EditableSettingsState["phase"];
  message: string;
  skuFields: readonly Readonly<{ label: string; field: SkuField; value: string }>[];
  planningDateFrom: string;
  planningDateTo: string;
}>;

export function projectEditableSettings(state: EditableSettingsState): EditableSettingsViewModel {
  const draft = state.draft;
  return {
    phase: state.phase,
    message: state.message ?? "",
    skuFields:
      draft === null
        ? []
        : [
            {
              label: "Free Tastings",
              field: "freeTastingSkus",
              value: draft.freeTastingSkus.join("\n"),
            },
            {
              label: "1-Day Tasting",
              field: "oneDayTastingSkus",
              value: draft.oneDayTastingSkus.join("\n"),
            },
            {
              label: "Healthy Meals",
              field: "healthyMealSkus",
              value: draft.healthyMealSkus.join("\n"),
            },
          ],
    planningDateFrom: draft?.planningDateFrom ?? "",
    planningDateTo: draft?.planningDateTo ?? "",
  };
}
