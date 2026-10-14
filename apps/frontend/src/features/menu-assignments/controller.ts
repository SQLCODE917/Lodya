import { PLANNING_DAYS, type MenuPosition, type MenuPositionDiagnostic } from "@lodya/core";
export type MenuEntry = Readonly<{
  position: MenuPosition;
  warnings: readonly MenuPositionDiagnostic[];
}>;
export function changeMenuCell(entry: MenuEntry, field: string, value: string): MenuEntry {
  const position = entry.position;
  if (field === "displayGroup") {
    const displayGroup = Number(value);
    return displayGroup === position.displayGroup
      ? entry
      : { ...entry, position: { ...position, displayGroup } };
  }
  const day = PLANNING_DAYS.find((candidate) => candidate === field);
  if (day === undefined || (position.assignments[day]?.dishName ?? "") === value) return entry;
  return {
    ...entry,
    position: {
      ...position,
      assignments: {
        ...position.assignments,
        [day]: value === "" ? null : { planningDay: day, dishName: value, recipeSourceKey: null },
      },
    },
  };
}
