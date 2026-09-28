import { PLANNING_DAYS, type PlanningDay } from "@lodya/core";

import type { MenuAssignmentsState } from "./controller.js";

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

export type MenuAssignmentsViewModel = Readonly<{
  phase: MenuAssignmentsState["phase"];
  message: string;
  headings: readonly string[];
  rows: readonly Readonly<{
    menuPositionId: string;
    customerDisplayName: string;
    position: string;
    displayGroup: string;
    assignments: readonly Readonly<{
      day: string;
      label: string;
      dishName: string;
      missingRecipe: boolean;
    }>[];
  }>[];
}>;

export function projectMenuAssignments(state: MenuAssignmentsState): MenuAssignmentsViewModel {
  return {
    phase: state.phase,
    message: state.message ?? "",
    headings: [
      "Customer",
      "Position",
      "Display Group",
      ...PLANNING_DAYS.map((day) => LABELS[day]),
      "Action",
    ],
    rows: state.menuPositions.map((position) => ({
      menuPositionId: position.menuPositionId,
      customerDisplayName: position.customerDisplayName,
      position: String(position.position),
      displayGroup: String(position.displayGroup),
      assignments: PLANNING_DAYS.map((day) => ({
        day,
        label: LABELS[day],
        dishName: position.assignments[day]?.dishName ?? "",
        missingRecipe:
          position.assignments[day] !== null && position.assignments[day]?.recipeSourceKey === null,
      })),
    })),
  };
}
