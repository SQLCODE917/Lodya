import {
  type EditableSettingsSnapshot,
  LOAD_SETTINGS_CONTRACT,
  UPDATE_SETTINGS_CONTRACT,
} from "@lodya/core";
import {
  mountRecordWorkflow,
  type WorkflowHandle,
  type WorkflowOptions,
} from "../../adapters/browser/record-workflow.js";
import { createSaveExecutor } from "../../adapters/http/save-executor.js";
import type { NetworkExecutor } from "../../adapters/http/fetch-executor.js";
import { changeSettingsCell } from "./controller.js";
import { projectEditableSettings } from "./view-model.js";
import { renderEditableSettings } from "./view.js";
/* v8 ignore start -- Playwright covers the browser adapter. */
export async function mountEditableSettings(
  root: ParentNode,
  execute: NetworkExecutor,
  initial: Promise<EditableSettingsSnapshot>,
  hooks: WorkflowOptions = {},
): Promise<WorkflowHandle | null> {
  const container = root.querySelector<HTMLElement>("#editable-settings-view");
  if (container === null) return null;
  let first: Promise<EditableSettingsSnapshot> | undefined = initial;
  const save = createSaveExecutor(execute);
  return mountRecordWorkflow(container, {
    ...hooks,
    async load() {
      const request = first ?? execute(LOAD_SETTINGS_CONTRACT, undefined);
      first = undefined;
      const snapshot = await request;
      return snapshot.state === "available" ? [snapshot.settings] : [];
    },
    key: () => "settings",
    change: changeSettingsCell,
    async save(settings) {
      const ack = await save(UPDATE_SETTINGS_CONTRACT, {
        healthyMealSkus: settings.healthyMealSkus,
      });
      if (ack.outcome === "superseded") return ack;
      return ack.result.outcome === "updated"
        ? { outcome: "saved", record: ack.result.settings }
        : {
            outcome: "failed",
            message: ack.result.diagnostics.map(({ message }) => message).join(" "),
          };
    },
    project: projectEditableSettings,
    render: renderEditableSettings,
    cells: (view) => view.rows.map((row) => row.cell),
  });
}
/* v8 ignore stop */
