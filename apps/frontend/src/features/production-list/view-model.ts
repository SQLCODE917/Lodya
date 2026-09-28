import { PLANNING_DAYS, type PlanningDay } from "@lodya/core";

import type { ProductionListState } from "./controller.js";

const LABELS: Record<PlanningDay, string> = {
  monday: "Monday",
  tuesday: "Tuesday",
  wednesday: "Wednesday",
  thursday: "Thursday",
  friday: "Friday",
  saturday: "Saturday",
  sunday: "Sunday",
  nextMonday: "Next Monday",
};

export type ProductionListViewModel = Readonly<{
  phase: ProductionListState["phase"];
  empty: boolean;
  caption: string;
  options: readonly Readonly<{ value: string; label: string; selected: boolean }>[];
  rows: readonly Readonly<{
    displayGroup: string;
    dishName: string;
    englishName: string;
    quantity: string;
    chinesePreparation: string;
    englishPreparation: string;
    warnings: readonly string[];
  }>[];
}>;

export function projectProductionList(state: ProductionListState): ProductionListViewModel {
  const snapshot = state.snapshot;
  return {
    phase: state.phase,
    empty: snapshot !== null && PLANNING_DAYS.every((day) => snapshot.lists[day].length === 0),
    caption: `${LABELS[state.selectedDay]} Production List`,
    options: PLANNING_DAYS.map((day) => ({
      value: day,
      label: LABELS[day],
      selected: day === state.selectedDay,
    })),
    rows:
      snapshot?.lists[state.selectedDay].map((row) => ({
        displayGroup: String(row.displayGroup),
        dishName: row.dishName,
        englishName: row.englishName ?? "",
        quantity: String(row.quantity),
        chinesePreparation: row.chinesePreparation,
        englishPreparation: row.englishPreparation,
        warnings: snapshot.warnings
          .filter(
            (warning) =>
              warning.planningDay === row.planningDay &&
              warning.displayGroup === row.displayGroup &&
              warning.dishName === row.dishName,
          )
          .map((warning) => warning.message),
      })) ?? [],
  };
}
