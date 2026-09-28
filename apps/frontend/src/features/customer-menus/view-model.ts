import { PLANNING_DAYS, type PlanningDay } from "@lodya/core";

import type { CustomerMenusState } from "./controller.js";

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

export type CustomerMenusViewModel = Readonly<{
  phase: CustomerMenusState["phase"];
  caption: string;
  options: readonly Readonly<{ value: string; label: string; selected: boolean }>[];
  rows: readonly Readonly<{
    displayName: string;
    mealPlanDay: string;
    items: readonly Readonly<{ position: string; dishName: string; missingRecipe: boolean }>[];
  }>[];
}>;

export function projectCustomerMenus(state: CustomerMenusState): CustomerMenusViewModel {
  return {
    phase: state.phase,
    caption: `${LABELS[state.selectedDay]} Customer Menus`,
    options: PLANNING_DAYS.map((day) => ({
      value: day,
      label: LABELS[day],
      selected: day === state.selectedDay,
    })),
    rows:
      state.snapshot?.menus[state.selectedDay].map((menu) => ({
        displayName: menu.displayName,
        mealPlanDay: menu.mealPlanDay === null ? "Skipped" : `Day ${menu.mealPlanDay}`,
        items: menu.items.map((item) => ({
          position: String(item.position),
          dishName: item.dishName,
          missingRecipe: item.recipeSourceKey === null,
        })),
      })) ?? [],
  };
}
