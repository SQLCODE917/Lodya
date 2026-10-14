import {
  LIST_MENU_POSITIONS_CONTRACT,
  UPDATE_MENU_POSITION_CONTRACT,
  type PlanningDay,
} from "@lodya/core";

import type { NetworkExecutor } from "../../adapters/http/fetch-executor.js";
import { createSaveExecutor } from "../../adapters/http/save-executor.js";
import {
  INITIAL_MENU_ASSIGNMENTS_STATE,
  reduceMenuAssignments,
  type MenuAssignmentsAction,
  type MenuAssignmentsEffect,
} from "./controller.js";
import { renderMenuAssignments } from "./view.js";
import { projectMenuAssignments } from "./view-model.js";

/* v8 ignore start -- Playwright covers the browser adapter. */
export async function mountMenuAssignments(
  root: ParentNode,
  execute: NetworkExecutor,
): Promise<void> {
  const container = root.querySelector<HTMLElement>("#menu-assignments-view");
  if (container === null) return;
  let state = INITIAL_MENU_ASSIGNMENTS_STATE;
  const save = createSaveExecutor(execute);
  const render = () => {
    container.innerHTML = renderMenuAssignments(projectMenuAssignments(state));
    container.setAttribute("aria-busy", state.phase === "loading" ? "true" : "false");
  };
  const run = async (effects: readonly MenuAssignmentsEffect[]) => {
    for (const effect of effects) {
      try {
        if (effect.type === "load") {
          const snapshot = await execute(LIST_MENU_POSITIONS_CONTRACT, undefined);
          dispatch({ type: "loaded", ...snapshot });
        } else {
          const ack = await save(UPDATE_MENU_POSITION_CONTRACT, effect.menuPosition);
          if (ack.outcome === "completed") dispatch({ type: "saveCompleted", result: ack.result });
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
