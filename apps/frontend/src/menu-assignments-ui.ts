import {
  LIST_MENU_POSITIONS_CONTRACT,
  PLANNING_DAYS,
  UPDATE_MENU_POSITION_CONTRACT,
  type MenuPosition,
  type MenuPositionDiagnostic,
  type PlanningDay,
  type UpdateMenuPositionResult,
} from "@lodya/core";

import type { NetworkExecutor } from "./network.js";
import { escapeHtml, renderEmptyState, renderTableFrame } from "./table-ui.js";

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

function dishControl(position: MenuPosition, day: PlanningDay): string {
  const assignment = position.assignments[day];
  const warning = assignment !== null && assignment.recipeSourceKey === null;
  return `<td><input aria-label="${LABELS[day]} for ${escapeHtml(position.customerDisplayName)} position ${position.position}" data-menu-dish="${escapeHtml(position.menuPositionId)}" data-planning-day="${day}" value="${escapeHtml(assignment?.dishName ?? "")}">${warning ? '<small role="status">Missing Recipe</small>' : ""}</td>`;
}

export function renderMenuAssignments(state: MenuAssignmentsState): string {
  if (state.phase === "loading") return "<p>Loading Menu Assignments…</p>";
  if (state.phase === "failed") {
    return `<p role="alert">${escapeHtml(state.message ?? "Unable to load Menu Assignments.")}</p>`;
  }
  if (state.menuPositions.length === 0) {
    return renderEmptyState("No Menu Assignments are available.");
  }
  const rows = state.menuPositions.map(
    (position) =>
      `<tr><th scope="row">${escapeHtml(position.customerDisplayName)}</th><td>${position.position}</td><td><input type="number" min="1" step="1" aria-label="Display Group for ${escapeHtml(position.customerDisplayName)} position ${position.position}" data-menu-group="${escapeHtml(position.menuPositionId)}" value="${position.displayGroup}"></td>${PLANNING_DAYS.map((day) => dishControl(position, day)).join("")}<td><button type="submit" data-save-menu-position="${escapeHtml(position.menuPositionId)}">Save</button></td></tr>`,
  );
  return `<p data-menu-message aria-live="polite">${escapeHtml(state.message ?? "")}</p><form data-menu-assignments-form>${renderTableFrame({ caption: "Menu Assignments by Customer and Planning Day", headings: ["Customer", "Position", "Display Group", ...PLANNING_DAYS.map((day) => LABELS[day]), "Action"], rows })}</form>`;
}

/* v8 ignore start -- Playwright covers the browser adapter. */
export async function mountMenuAssignments(
  root: ParentNode,
  execute: NetworkExecutor,
): Promise<void> {
  const container = root.querySelector<HTMLElement>("#menu-assignments-view");
  if (container === null) return;
  let state = INITIAL_MENU_ASSIGNMENTS_STATE;
  const render = () => {
    container.innerHTML = renderMenuAssignments(state);
    container.setAttribute("aria-busy", state.phase === "loading" ? "true" : "false");
  };
  const run = async (effects: readonly MenuAssignmentsEffect[]) => {
    for (const effect of effects) {
      try {
        if (effect.type === "load") {
          const snapshot = await execute(LIST_MENU_POSITIONS_CONTRACT, undefined);
          dispatch({ type: "loaded", ...snapshot });
        } else {
          dispatch({
            type: "saveCompleted",
            result: await execute(UPDATE_MENU_POSITION_CONTRACT, effect.menuPosition),
          });
        }
      } catch {
        dispatch({ type: "failed" });
      }
    }
  };
  const dispatch = (action: MenuAssignmentsAction, rerender = true) => {
    const transition = reduceMenuAssignments(state, action);
    state = transition.state;
    if (rerender) render();
    void run(transition.effects);
  };
  container.addEventListener("input", (event) => {
    const input = event.target as HTMLInputElement | null;
    const groupId = input?.dataset.menuGroup;
    if (groupId !== undefined) {
      dispatch(
        { type: "displayGroupChanged", menuPositionId: groupId, value: input?.value ?? "" },
        false,
      );
      return;
    }
    const menuPositionId = input?.dataset.menuDish;
    const day = input?.dataset.planningDay as PlanningDay | undefined;
    if (menuPositionId !== undefined && day !== undefined) {
      dispatch({ type: "dishChanged", menuPositionId, day, value: input?.value ?? "" }, false);
    }
  });
  container.addEventListener("submit", (event) => {
    event.preventDefault();
    const submitter = (event as SubmitEvent).submitter as HTMLElement | null;
    const menuPositionId = submitter?.dataset.saveMenuPosition;
    if (menuPositionId !== undefined) dispatch({ type: "saveRequested", menuPositionId });
  });
  render();
  await run([{ type: "load" }]);
}
/* v8 ignore stop */
