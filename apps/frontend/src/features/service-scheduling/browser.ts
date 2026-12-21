import {
  SAVE_SERVICE_SCHEDULE_CONTRACT,
  SERVICE_PREVIEW_CONTRACT,
  type DemandRange,
} from "@lodya/core";
import type { NetworkExecutor } from "../../adapters/http/fetch-executor.js";
import {
  acceptSchedule,
  INITIAL_SCHEDULING_STATE,
  scheduleCommand,
  selectScheduleLine,
} from "./controller.js";
import { projectDemandTables, projectScheduleEditor } from "./view-model.js";
import { renderDemandTables, renderScheduleEditor, renderScheduleWorkflow } from "./view.js";

/* v8 ignore start -- Playwright covers the browser adapter. */
export async function mountServiceScheduling(root: ParentNode, execute: NetworkExecutor) {
  const container = root.querySelector<HTMLElement>("#service-scheduling-view");
  if (container === null) return null;
  container.innerHTML = renderScheduleWorkflow();
  const editor = container.querySelector<HTMLFormElement>("[data-schedule-editor]");
  const filter = container.querySelector<HTMLFormElement>("[data-demand-range]");
  const scheduleStatus = container.querySelector<HTMLOutputElement>("[data-schedule-status]");
  const demandStatus = container.querySelector<HTMLOutputElement>("[data-demand-status]");
  const tables = container.querySelector<HTMLElement>("[data-demand-tables]");
  if (!editor || !filter || !scheduleStatus || !demandStatus || !tables)
    throw new Error("Service Scheduling controls are missing.");

  let state = INITIAL_SCHEDULING_STATE;
  let dirty = false;
  let busy = false;
  const renderEditor = () => {
    editor.innerHTML = renderScheduleEditor(projectScheduleEditor(state));
  };
  renderEditor();

  function setBusy(value: boolean) {
    busy = value;
    for (const form of [editor, filter]) {
      const fieldset = form?.querySelector("fieldset");
      if (fieldset) fieldset.disabled = value;
    }
  }

  async function load(range: DemandRange | null): Promise<boolean> {
    if (!demandStatus || !tables) return false;
    try {
      const result = await execute(SERVICE_PREVIEW_CONTRACT, range);
      if (result.outcome === "rejected") {
        demandStatus.value = result.reason;
        return false;
      }
      state = { ...state, preview: result.preview, range };
      if (!dirty) {
        state = selectScheduleLine(state, state.selectedLineId ?? 0);
        renderEditor();
      }
      tables.innerHTML = renderDemandTables(projectDemandTables(result.preview));
      demandStatus.value = range === null ? "" : "Preview updated.";
      return true;
    } catch {
      demandStatus.value = "Could not load Service Scheduling. Try Preview demand again.";
      return false;
    }
  }

  async function refresh(range = state.range): Promise<boolean> {
    if (busy) return false;
    setBusy(true);
    try {
      return await load(range);
    } finally {
      setBusy(false);
    }
  }

  function read(form: HTMLFormElement) {
    const fields = new FormData(form);
    return (name: string) => String(fields.get(name) ?? "");
  }

  editor.addEventListener("change", (event) => {
    const target = event.target;
    if (!(target instanceof HTMLSelectElement) || target.name !== "lineId") return;
    state = selectScheduleLine(state, Number(target.value));
    dirty = false;
    scheduleStatus.value = "";
    renderEditor();
    editor.querySelector<HTMLSelectElement>('[name="lineId"]')?.focus();
  });
  editor.addEventListener("input", () => {
    dirty = true;
    scheduleStatus.value = "";
  });
  editor.addEventListener("submit", (event) => {
    event.preventDefault();
    if (busy) return;
    const field = read(editor);
    const command = scheduleCommand(state, {
      customerId: field("customerId"),
      firstServiceDate: field("start"),
      allowance: field("allowance"),
      skips: field("skips"),
    });
    if (command === null) return;
    setBusy(true);
    scheduleStatus.value = "Saving schedule…";
    void (async () => {
      try {
        const result = await execute(SAVE_SERVICE_SCHEDULE_CONTRACT, command);
        if (result.outcome === "rejected") {
          scheduleStatus.value = result.reason;
          return;
        }
        state = acceptSchedule(state, result.schedule);
        dirty = false;
        await load(state.range);
        scheduleStatus.value = "Schedule saved.";
      } catch {
        scheduleStatus.value = "Could not save the schedule. Try again.";
      } finally {
        setBusy(false);
      }
    })();
  });
  filter.addEventListener("submit", (event) => {
    event.preventDefault();
    const field = read(filter);
    void refresh({ from: field("from"), through: field("through") });
  });
  await refresh();
  return { refresh, hasUnsaved: () => dirty || busy };
}
/* v8 ignore stop */
