import type { PlanningCalendar } from "../../adapters/browser/planning-calendar.js";
import {
  SAVE_SERVICE_SCHEDULE_CONTRACT,
  SCHEDULE_DISCOVERY_CONTRACT,
  SERVICE_PREVIEW_CONTRACT,
  type DemandRange,
  type ServicePreview,
} from "@lodya/core";
import type { NetworkExecutor } from "../../adapters/http/fetch-executor.js";
import {
  acceptSchedule,
  INITIAL_SCHEDULING_STATE,
  scheduleCommand,
  selectScheduleLine,
} from "./controller.js";
import { projectDemandTables, projectLinePage, projectScheduleEditor } from "./view-model.js";
import {
  renderDemandTables,
  renderOptions,
  renderScheduleEditor,
  renderScheduleWorkflow,
} from "./view.js";

/* v8 ignore start -- Playwright covers the browser adapter. */
export async function mountServiceScheduling(
  root: ParentNode,
  execute: NetworkExecutor,
  calendar: PlanningCalendar,
  onSaved: (revisionChanged: boolean) => void,
) {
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

  const finder = container.querySelector<HTMLFieldSetElement>("[data-line-finder]");
  const search = finder?.querySelector("input");
  const status = finder?.querySelector("select");
  const previous = finder?.querySelector<HTMLButtonElement>("[data-previous]");
  const next = finder?.querySelector<HTMLButtonElement>("[data-next]");
  const count = finder?.querySelector("output");
  if (!finder || !search || !status || !previous || !next || !count)
    throw new Error("Order Line search controls are missing.");

  let state = INITIAL_SCHEDULING_STATE;
  let dirty = false;
  let busy = false;
  let page = projectLinePage({ lines: [], page: 0, total: 0, selected: null });
  let demand: ServicePreview = { customers: [], lines: [], demand: [] };
  let range: DemandRange | null = null;
  let discoveryRequest = 0;
  const renderTables = () => {
    tables.innerHTML = renderDemandTables(projectDemandTables(demand, page.lines));
  };
  const updateAllocation = () => {
    const confirmation = editor.querySelector<HTMLInputElement>('[name="allocationConfirmed"]');
    if (!confirmation) return;
    const allowance = editor.querySelector<HTMLInputElement>('[name="allowance"]');
    const required = Boolean(allowance?.value);
    confirmation.checked = false;
    confirmation.required = required;
    confirmation.disabled = !required;
    const label = confirmation.closest("label");
    if (label) label.hidden = !required;
  };
  const renderEditor = () => {
    editor.innerHTML = renderScheduleEditor(projectScheduleEditor(state, page.lines));
    const start = editor.querySelector<HTMLInputElement>('[name="start"]');
    if (start && !start.value) start.min = calendar.current.from;
    updateAllocation();
  };
  const showPage = async (index: number, rebuild = false): Promise<boolean> => {
    const request = ++discoveryRequest;
    const selectedLineId = state.selectedLineId;
    const mode = status.value === "review" || status.value === "confirmed" ? status.value : "all";
    try {
      const result = await execute(SCHEDULE_DISCOVERY_CONTRACT, {
        search: search.value,
        status: mode,
        page: index,
        selectedLineId,
      });
      if (request !== discoveryRequest) return false;
      const previousSelection = state.lines.find((line) => line.lineId === state.selectedLineId);
      const selected =
        state.selectedLineId === selectedLineId && !dirty ? result.selected : previousSelection;
      const lines =
        selected && !result.lines.some((line) => line.lineId === selected.lineId)
          ? [...result.lines, selected]
          : result.lines;
      state = { ...state, customers: result.customers, lines };
      if (!dirty && rebuild) state = selectScheduleLine(state, state.selectedLineId ?? 0);
      page = projectLinePage(result);
      previous.disabled = page.index === 0;
      next.disabled = page.index === page.last;
      count.value = page.count;
      if (!dirty && rebuild) renderEditor();
      else {
        const select = editor.querySelector<HTMLSelectElement>('[name="lineId"]');
        if (select) {
          const options = projectScheduleEditor(state, page.lines).lines;
          select.innerHTML = `<option value="">Choose an Order Line</option>${renderOptions(options)}`;
        }
      }
      renderTables();
      return true;
    } catch {
      if (request === discoveryRequest) count.value = "Could not find Order Lines. Try again.";
      return false;
    }
  };
  search.addEventListener("input", () => {
    void showPage(0);
  });
  status.addEventListener("change", () => {
    void showPage(0);
  });
  previous.addEventListener("click", () => {
    void showPage(page.index - 1);
  });
  next.addEventListener("click", () => {
    void showPage(page.index + 1);
  });
  renderEditor();

  const setBusy = (value: boolean) => {
    busy = value;
    finder.disabled = value;
    for (const form of [editor, filter]) {
      const fieldset = form.querySelector("fieldset");
      if (fieldset) fieldset.disabled = value;
    }
  };

  let demandRequest = 0;
  function setWeek(week: DemandRange) {
    demandRequest++;
    for (const key of ["from", "through"] as const) {
      const field = filter?.querySelector<HTMLInputElement>(`[name="${key}"]`);
      if (field) field.value = week[key];
    }
    range = null;
    demand = { customers: [], lines: [], demand: [] };
    if (demandStatus) demandStatus.value = "";
    renderTables();
    if (!dirty) renderEditor();
  }
  setWeek(calendar.active);
  calendar.onChange(setWeek);
  const loadDemand = async (requestedRange: DemandRange): Promise<boolean> => {
    try {
      const request = ++demandRequest;
      const result = await execute(SERVICE_PREVIEW_CONTRACT, requestedRange);
      if (request !== demandRequest) return false;
      if (result.outcome === "rejected") {
        demandStatus.value = result.reason;
        return false;
      }
      demand = result.preview;
      range = requestedRange;
      renderTables();
      demandStatus.value = "Preview updated.";
      return true;
    } catch {
      demandStatus.value = "Could not load Service Scheduling. Try Preview demand again.";
      return false;
    }
  };

  async function refresh(): Promise<boolean> {
    if (busy) return false;
    setBusy(true);
    try {
      const found = await showPage(page.index, true);
      const loaded = range === null || (await loadDemand(range));
      return found && loaded;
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
  editor.addEventListener("input", (event) => {
    if (
      event.target instanceof HTMLElement &&
      event.target.matches('[name="allowance"], [name="customerId"]')
    )
      updateAllocation();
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
      allocationConfirmed: field("allocationConfirmed") === "on",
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
        onSaved(result.schedule.revision !== command.expectedRevision);
        state = acceptSchedule(state, result.schedule);
        dirty = false;
        await showPage(page.index, true);
        if (range !== null) await loadDemand(range);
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
    if (busy) return;
    const field = read(filter);
    setBusy(true);
    void loadDemand({ from: field("from"), through: field("through") }).finally(() =>
      setBusy(false),
    );
  });
  await refresh();
  return { refresh, hasUnsaved: () => dirty || busy };
}
/* v8 ignore stop */
