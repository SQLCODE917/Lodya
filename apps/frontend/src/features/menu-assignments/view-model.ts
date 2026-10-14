import { PLANNING_DAYS, type PlanningDay } from "@lodya/core";
import { recordStatus, type RecordEdit } from "../../shared/editing/record-state.js";
import type { EditableCell } from "../../shared/presentation/editable-cell.js";
import type { MenuEntry } from "./controller.js";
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
  phase: "loading" | "ready" | "failed";
  headings: readonly string[];
  rows: readonly Readonly<{
    recordKey: string;
    customerDisplayName: string;
    position: string;
    cells: readonly EditableCell[];
  }>[];
}>;
export function projectMenuAssignments(
  states: readonly RecordEdit<MenuEntry>[],
  phase: MenuAssignmentsViewModel["phase"] = "ready",
): MenuAssignmentsViewModel {
  return {
    phase,
    headings: ["Customer", "Position", "Display Group", ...PLANNING_DAYS.map((day) => LABELS[day])],
    rows: states.map((state) => {
      const position = state.record.position;
      const label = `${position.customerDisplayName} position ${position.position}`;
      return {
        recordKey: position.menuPositionId,
        customerDisplayName: position.customerDisplayName,
        position: String(position.position),
        cells: [
          {
            recordKey: position.menuPositionId,
            key: "displayGroup",
            label: `Display Group for ${label}`,
            value: String(position.displayGroup),
            kind: "integer",
            required: true,
            status: recordStatus(state),
          },
          ...PLANNING_DAYS.map(
            (day): EditableCell => ({
              recordKey: position.menuPositionId,
              key: day,
              label: `${LABELS[day]} for ${label}`,
              value: position.assignments[day]?.dishName ?? "",
              status: recordStatus(state),
              warning: position.assignments[day]?.recipeSourceKey === null ? "Recipe" : null,
            }),
          ),
        ],
      };
    }),
  };
}
