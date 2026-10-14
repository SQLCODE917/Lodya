import { LIST_MENU_POSITIONS_CONTRACT, UPDATE_MENU_POSITION_CONTRACT } from "@lodya/core";
import {
  mountRecordWorkflow,
  type WorkflowHandle,
  type WorkflowOptions,
} from "../../adapters/browser/record-workflow.js";
import { createSaveExecutor } from "../../adapters/http/save-executor.js";
import type { NetworkExecutor } from "../../adapters/http/fetch-executor.js";
import { changeMenuCell, type MenuEntry } from "./controller.js";
import { projectMenuAssignments } from "./view-model.js";
import { renderMenuAssignments } from "./view.js";
/* v8 ignore start -- Playwright covers the browser adapter. */
export async function mountMenuAssignments(
  root: ParentNode,
  execute: NetworkExecutor,
  hooks: WorkflowOptions = {},
): Promise<WorkflowHandle | null> {
  const container = root.querySelector<HTMLElement>("#menu-assignments-view");
  if (container === null) return null;
  const save = createSaveExecutor(execute);
  return mountRecordWorkflow(container, {
    ...hooks,
    async load(): Promise<readonly MenuEntry[]> {
      const snapshot = await execute(LIST_MENU_POSITIONS_CONTRACT, undefined);
      return snapshot.menuPositions.map((position) => ({
        position,
        warnings: snapshot.warnings.filter(
          ({ cell }) => Number(/\d+$/.exec(cell)?.[0]) === position.sourceRow,
        ),
      }));
    },
    key: (entry) => entry.position.menuPositionId,
    change: changeMenuCell,
    async save(entry) {
      const ack = await save(UPDATE_MENU_POSITION_CONTRACT, entry.position);
      if (ack.outcome === "superseded") return ack;
      const result = ack.result;
      if (result.outcome === "updated")
        return {
          outcome: "saved",
          record: { position: result.menuPosition, warnings: result.warnings },
        };
      return {
        outcome: "failed",
        message:
          result.outcome === "not_found"
            ? "This Menu Position no longer exists."
            : result.diagnostics.map(({ message }) => message).join(" "),
      };
    },
    project: projectMenuAssignments,
    render: renderMenuAssignments,
    cells: (view) => view.rows.flatMap((row) => row.cells),
    patch(view) {
      const names = new Map(view.rows.map((row) => [row.recordKey, row.customerDisplayName]));
      for (const row of container.querySelectorAll<HTMLElement>("[data-record-row]")) {
        const label = row.querySelector("[data-customer-label]");
        const name = names.get(row.dataset.recordRow ?? "");
        if (label !== null && name !== undefined) label.textContent = name;
      }
    },
  });
}
/* v8 ignore stop */
