import { weekHeading } from "../../shared/presentation/calendar.js";
import type { PlanningCalendar } from "../../adapters/browser/planning-calendar.js";
import {
  serviceWeek,
  editDelivery,
  SAVE_SERVICE_SCHEDULE_CONTRACT,
  SCHEDULE_DISCOVERY_CONTRACT,
  SERVICE_PREVIEW_CONTRACT,
  type ScheduleLine,
  type ScheduleCustomer,
  type DemandRange,
  type ScheduleFilter,
  type ServiceSchedule,
  type SaveServiceSchedule,
  type ServicePreview,
} from "@lodya/core";
import { bindEditableCells, type CellEditor } from "../../adapters/browser/editable-cells.js";
import type { NetworkExecutor } from "../../adapters/http/fetch-executor.js";
import { scheduleOrder } from "./controller.js";
import { projectWeek, projectResults, projectSchedule } from "./view-model.js";
import { renderWeek, renderResults, renderSchedule } from "./view.js";

/* v8 ignore start -- Playwright covers the browser adapter. */
function today() {
  return new Intl.DateTimeFormat("sv-SE").format(new Date());
}

export function mountWeeklySchedule(
  root: Document,
  execute: NetworkExecutor,
  accepted: () => void,
  changed: () => void,
  calendar: PlanningCalendar,
  plan: (week: DemandRange, demand: ServicePreview["demand"]) => void,
) {
  const week = root.getElementById("week");
  if (!week) return null;
  function control<T extends HTMLElement>(selector: string) {
    const element = week?.querySelector<T>(selector);
    if (!element) throw new Error(`Missing weekly schedule control ${selector}`);
    return element;
  }
  const grid = control("[data-week-grid]");
  const heading = control("[data-week-range]");
  const message = control<HTMLOutputElement>("[data-week-message]");
  const search = control<HTMLInputElement>("input[type=search]");
  const filter = control<HTMLSelectElement>("[data-week-filter]");
  const planButton = control<HTMLButtonElement>("[data-plan]");
  const cancel = control<HTMLButtonElement>("[data-cancel]");
  const results = control("[data-week-results]");
  const form = control<HTMLFormElement>("form");
  let range = calendar.active;
  let editor: CellEditor | undefined;
  let shape = "";
  let loadVersion = 0;
  const schedules = new Map<number, ServiceSchedule>();
  let pending = 0;
  let writes = Promise.resolve();
  let selected: ScheduleLine | null = null;
  let matches: readonly ScheduleLine[] = [];
  let searchVersion = 0;
  let page = 0;
  let customers: readonly ScheduleCustomer[] = [];
  let demand: ServicePreview["demand"] | null = null;
  function updatePlan() {
    planButton.hidden = range.from < calendar.current.from;
    planButton.disabled = planButton.hidden || !demand || hasUnsaved() || !!selected;
  }
  planButton.addEventListener("click", () => {
    if (demand && !planButton.disabled) plan(range, demand);
  });
  const hasUnsaved = () => pending > 0 || !!editor?.hasDraft();
  const warnBeforeLeaving = (event: BeforeUnloadEvent) => event.preventDefault();
  function updateEditingState() {
    if (hasUnsaved()) window.addEventListener("beforeunload", warnBeforeLeaving);
    else window.removeEventListener("beforeunload", warnBeforeLeaving);
    updatePlan();
    changed();
  }

  function draw(preview: ServicePreview) {
    schedules.clear();
    for (const line of preview.lines) if (line.schedule) schedules.set(line.lineId, line.schedule);
    const view = projectWeek(range, today(), preview, range.from < calendar.current.from);
    const signature = JSON.stringify([
      range,
      view.rows.map(({ name, detail, cells }) => [name, detail, cells[0]?.recordKey]),
    ]);
    if (signature !== shape) {
      shape = signature;
      editor?.destroy();
      grid.innerHTML = renderWeek(view);
      editor = view.readOnly
        ? undefined
        : bindEditableCells(grid, {
            commit: (key, date, value) => {
              const id = Number(key);
              enqueue(() => {
                const schedule = schedules.get(id);
                if (!schedule) return { reason: "This schedule changed. Check the week again." };
                return editDelivery(schedule, date, value === "" ? null : Number(value));
              });
            },
            invalid: (reason) => {
              message.value = reason ?? "";
            },
            changed: updateEditingState,
          });
    } else {
      editor?.sync(view.rows.flatMap((row) => row.cells.filter((cell) => cell !== null)));
    }
    grid.querySelector("[aria-current]")?.removeAttribute("aria-current");
    if (view.today > 1)
      grid.querySelector(`thead th:nth-child(${view.today})`)?.setAttribute("aria-current", "date");
  }

  async function refresh() {
    const version = ++loadVersion;
    const history = range.from < calendar.current.from;
    calendar.select(range.from);
    control("[data-week-history]").hidden = !history;
    control("[data-week-help]").hidden = history;
    demand = null;
    updatePlan();
    filter.hidden = history;
    search.disabled = history;
    search.hidden = history;
    heading.textContent = weekHeading(range.from, range.through);
    grid.setAttribute("aria-busy", "true");
    try {
      const response = await execute(SERVICE_PREVIEW_CONTRACT, range);
      if (version !== loadVersion) return false;
      if (response.outcome === "rejected") {
        message.value = response.reason;
        return false;
      }
      draw(response.preview);
      demand = response.preview.demand;
      updatePlan();
      if (!history && (search.value || filter.value !== "all") && !selected) void find(page);
      return true;
    } catch {
      if (version === loadVersion)
        message.value = "Could not load the week. Select the week again to refresh.";
      return false;
    } finally {
      if (version === loadVersion) grid.setAttribute("aria-busy", "false");
    }
  }
  function resetSearch() {
    message.value = "";
    searchVersion++;
    selected = null;
    search.value = "";
    filter.value = "all";
    updatePlan();
    matches = [];
    cancel.hidden = true;
    results.replaceChildren();
    form.replaceChildren();
  }
  function navigate(date: string, offset = 0) {
    if (editor?.hasDraft()) {
      message.value = "Finish the current edit or press Escape.";
      return;
    }
    resetSearch();
    range = serviceWeek(date, offset);
    shape = "";
    editor?.destroy();
    editor = undefined;
    grid.replaceChildren();
    void refresh();
  }
  function enqueue(command: () => SaveServiceSchedule | { reason: string }, fromForm = false) {
    pending++;
    updateEditingState();
    loadVersion++;
    message.value = "Saving schedule…";
    writes = writes.then(async () => {
      try {
        const request = command();
        if ("reason" in request) {
          message.value = request.reason;
          return;
        }
        const response = await execute(SAVE_SERVICE_SCHEDULE_CONTRACT, request);
        if (response.outcome === "rejected") {
          message.value = response.reason;
          return;
        }
        const saved = response.schedule;
        schedules.set(saved.lineId, saved);
        accepted();
        if (fromForm) {
          resetSearch();
          if (!request.expectedRevision || saved.firstServiceDate >= calendar.current.from)
            range = serviceWeek(saved.firstServiceDate);
        }
        message.value =
          saved.deliveryAllowance === null
            ? "Saved for review. Confirm deliveries before planning."
            : "Schedule saved.";
      } catch {
        message.value = "Could not confirm the save. Check the week and try again.";
      } finally {
        pending--;
        if (!pending) {
          const fieldset = form.querySelector("fieldset");
          if (fieldset) fieldset.disabled = false;
          await refresh();
          updateEditingState();
        }
      }
    });
  }

  async function find(index: number) {
    const request = ++searchVersion;
    results.replaceChildren();
    const show = !!search.value.trim() || filter.value !== "all";
    cancel.hidden = !show && !selected;
    if (!show) return;
    results.textContent = "Searching orders…";
    try {
      const response = await execute(SCHEDULE_DISCOVERY_CONTRACT, {
        search: search.value,
        page: index,
        status: filter.value as ScheduleFilter,
        selectedLineId: selected?.lineId ?? null,
      });
      if (request !== searchVersion) return;
      page = response.page;
      matches = response.lines;
      customers = response.customers;
      results.innerHTML = renderResults(projectResults(response));
    } catch {
      if (request === searchVersion) results.textContent = "Could not search orders. Try again.";
    }
  }
  search.addEventListener("input", () => void find(0));
  filter.addEventListener("change", () => void find(0));
  cancel.addEventListener("click", resetSearch);
  form.addEventListener("input", () => {
    const allowance = form.querySelector<HTMLInputElement>("[name=allowance]");
    const confirm = form.querySelector<HTMLInputElement>("[name=confirm]");
    if (allowance && confirm) confirm.required = allowance.value !== "";
  });
  form.addEventListener("click", (event) => {
    if (
      event.target instanceof Element &&
      event.target.closest("[data-jump]") &&
      selected?.schedule
    )
      navigate(selected.schedule.firstServiceDate);
  });
  results.addEventListener("click", (event) => {
    const button = event.target instanceof Element ? event.target.closest("button") : null;
    if (!button) return;
    if (button.dataset.page) {
      void find(page + Number(button.dataset.page));
      return;
    }
    const line = matches.find((item) => item.lineId === Number(button.dataset.line));
    if (!line || pending || line.entitlement.status === "payment") return;
    selected = line;
    updatePlan();
    message.value = "";
    results.replaceChildren();
    form.innerHTML = renderSchedule(projectSchedule(line, range.from, customers));
    if (!line.schedule)
      control<HTMLInputElement>("[data-week-add] input[type=date]").min = calendar.current.from;
    form.querySelector("select")?.focus();
  });
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!selected || pending || range.from < calendar.current.from) return;
    const data = new FormData(form);
    const nameOrId = String(data.get("recipient"));
    const command = scheduleOrder(selected, {
      recipient: form.querySelector("option[data-customer]:checked")
        ? { customerId: nameOrId }
        : { orderRecipient: nameOrId },
      start: String(data.get("start")),
      allowance: String(data.get("allowance") ?? ""),
      confirmed: data.has("confirm"),
      skips: String(data.get("skips") ?? ""),
    });
    const fieldset = form.querySelector("fieldset");
    if (fieldset) fieldset.disabled = true;
    enqueue(() => command, true);
  });
  for (const button of week.querySelectorAll<HTMLButtonElement>("[data-step]")) {
    button.addEventListener("click", () => {
      const offset = Number(button.dataset.step);
      const step = () => navigate(offset ? range.from : calendar.current.from, offset);
      if (pending) void writes.then(step);
      else step();
    });
  }
  grid.addEventListener("keydown", (event) => {
    if (event.isComposing || !(event.target instanceof HTMLInputElement)) return;
    const cell = event.target.closest("td");
    if (!cell) return;
    const row = cell.closest("tr");
    const vertical =
      event.key === "ArrowUp"
        ? row?.previousElementSibling
        : event.key === "ArrowDown"
          ? row?.nextElementSibling
          : null;
    const horizontal = event.key === "ArrowLeft" ? -1 : event.key === "ArrowRight" ? 1 : 0;
    const cells = Array.from(row?.querySelectorAll<HTMLTableCellElement>("[data-edit-cell]") ?? []);
    const next = horizontal
      ? cells[cells.indexOf(cell) + horizontal]
      : vertical?.querySelector<HTMLElement>(`td:nth-child(${cell.cellIndex + 1})`);
    if (next && event.target.checkValidity()) {
      event.preventDefault();
      next.focus();
    }
  });
  return {
    refresh,
    hasUnsaved,
    commitActive: () => editor?.commitActive(),
  };
}
/* v8 ignore stop */
