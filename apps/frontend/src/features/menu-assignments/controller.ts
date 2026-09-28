import type {
  MenuPosition,
  MenuPositionDiagnostic,
  PlanningDay,
  UpdateMenuPositionResult,
} from "@lodya/core";

export type MenuAssignmentsState = Readonly<{
  menuPositions: readonly MenuPosition[];
  warnings: readonly MenuPositionDiagnostic[];
  phase: "loading" | "ready" | "saving" | "failed";
  message: string | null;
}>;

export type MenuAssignmentsAction =
  | Readonly<{
      type: "loaded";
      menuPositions: readonly MenuPosition[];
      warnings: readonly MenuPositionDiagnostic[];
    }>
  | Readonly<{ type: "failed" }>
  | Readonly<{ type: "displayGroupChanged"; menuPositionId: string; value: string }>
  | Readonly<{
      type: "dishChanged";
      menuPositionId: string;
      day: PlanningDay;
      value: string;
    }>
  | Readonly<{ type: "saveRequested"; menuPositionId: string }>
  | Readonly<{ type: "saveCompleted"; result: UpdateMenuPositionResult }>;

export type MenuAssignmentsEffect =
  | Readonly<{ type: "load" }>
  | Readonly<{ type: "save"; menuPosition: MenuPosition }>;

export const INITIAL_MENU_ASSIGNMENTS_STATE: MenuAssignmentsState = Object.freeze({
  menuPositions: [],
  warnings: [],
  phase: "loading",
  message: null,
});

export function reduceMenuAssignments(
  state: MenuAssignmentsState,
  action: MenuAssignmentsAction,
): Readonly<{ state: MenuAssignmentsState; effects: readonly MenuAssignmentsEffect[] }> {
  if (action.type === "loaded") {
    return {
      state: {
        menuPositions: action.menuPositions,
        warnings: action.warnings,
        phase: "ready",
        message: null,
      },
      effects: [],
    };
  }
  if (action.type === "failed") {
    return {
      state: { ...state, phase: "failed", message: "Unable to load Menu Assignments." },
      effects: [],
    };
  }
  if (action.type === "displayGroupChanged") {
    return {
      state: {
        ...state,
        menuPositions: state.menuPositions.map((position) =>
          position.menuPositionId === action.menuPositionId
            ? { ...position, displayGroup: Number(action.value) }
            : position,
        ),
        message: null,
      },
      effects: [],
    };
  }
  if (action.type === "dishChanged") {
    return {
      state: {
        ...state,
        menuPositions: state.menuPositions.map((position) =>
          position.menuPositionId === action.menuPositionId
            ? {
                ...position,
                assignments: {
                  ...position.assignments,
                  [action.day]:
                    action.value === ""
                      ? null
                      : {
                          planningDay: action.day,
                          dishName: action.value,
                          recipeSourceKey: null,
                        },
                },
              }
            : position,
        ),
        message: null,
      },
      effects: [],
    };
  }
  if (action.type === "saveRequested") {
    const menuPosition = state.menuPositions.find(
      ({ menuPositionId }) => menuPositionId === action.menuPositionId,
    );
    return menuPosition === undefined
      ? { state, effects: [] }
      : {
          state: { ...state, phase: "saving", message: "Saving…" },
          effects: [{ type: "save", menuPosition }],
        };
  }
  if (action.type === "saveCompleted") {
    const result = action.result;
    if (result.outcome === "invalid") {
      return {
        state: {
          ...state,
          phase: "ready",
          message: result.diagnostics.map(({ message }) => message).join(" "),
        },
        effects: [],
      };
    }
    if (result.outcome === "not_found") {
      return {
        state: { ...state, phase: "ready", message: "The Menu Position no longer exists." },
        effects: [],
      };
    }
    return {
      state: {
        ...state,
        menuPositions: state.menuPositions.map((position) =>
          position.menuPositionId === result.menuPosition.menuPositionId
            ? result.menuPosition
            : position,
        ),
        warnings: [
          ...state.warnings.filter(
            ({ cell }) => Number(/\d+$/.exec(cell)?.[0]) !== result.menuPosition.sourceRow,
          ),
          ...result.warnings,
        ],
        phase: "ready",
        message:
          result.warnings.length === 0
            ? "Menu Position saved."
            : `Menu Position saved with ${result.warnings.length} missing Recipe warning${result.warnings.length === 1 ? "" : "s"}.`,
      },
      effects: [],
    };
  }
  return { state, effects: [] };
}
