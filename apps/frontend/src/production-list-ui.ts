import {
  PLANNING_DAYS,
  PRODUCTION_LIST_CONTRACT,
  type PlanningDay,
  type ProductionListRow,
  type ProductionListSnapshot,
} from "@lodya/core";

import type { NetworkExecutor } from "./network.js";
import { escapeHtml, renderEmptyState, renderTableFrame } from "./table-ui.js";

export type ProductionListState = Readonly<{
  snapshot: ProductionListSnapshot | null;
  selectedDay: PlanningDay;
  phase: "loading" | "ready" | "failed";
}>;

export type ProductionListAction =
  | Readonly<{ type: "loaded"; snapshot: ProductionListSnapshot }>
  | Readonly<{ type: "daySelected"; day: PlanningDay }>
  | Readonly<{ type: "failed" }>;

export type ProductionListEffect = Readonly<{ type: "load" }>;

export const INITIAL_PRODUCTION_LIST_STATE: ProductionListState = Object.freeze({
  snapshot: null,
  selectedDay: "monday",
  phase: "loading",
});

export function reduceProductionList(
  state: ProductionListState,
  action: ProductionListAction,
): Readonly<{ state: ProductionListState; effects: readonly ProductionListEffect[] }> {
  if (action.type === "loaded") {
    return { state: { ...state, snapshot: action.snapshot, phase: "ready" }, effects: [] };
  }
  if (action.type === "daySelected") {
    return { state: { ...state, selectedDay: action.day }, effects: [] };
  }
  return { state: { ...state, phase: "failed" }, effects: [] };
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

function warningText(snapshot: ProductionListSnapshot, row: ProductionListRow): string {
  const warnings = snapshot.warnings.filter(
    (warning) =>
      warning.planningDay === row.planningDay &&
      warning.displayGroup === row.displayGroup &&
      warning.dishName === row.dishName,
  );
  return warnings.length === 0
    ? ""
    : `<ul data-diagnostics>${warnings
        .map((warning) => `<li>${escapeHtml(warning.message)}</li>`)
        .join("")}</ul>`;
}

export function renderProductionList(state: ProductionListState): string {
  if (state.phase === "loading") return "<p>Loading Production List…</p>";
  if (state.phase === "failed" || state.snapshot === null) {
    return '<p role="alert">Unable to load Production List.</p>';
  }
  if (PLANNING_DAYS.every((day) => state.snapshot?.lists[day].length === 0)) {
    return renderEmptyState("No Production List entries are available.");
  }
  const options = PLANNING_DAYS.map(
    (day) =>
      `<option value="${day}"${day === state.selectedDay ? " selected" : ""}>${LABELS[day]}</option>`,
  ).join("");
  const rows = state.snapshot.lists[state.selectedDay].map(
    (row) =>
      `<tr><td>${row.displayGroup}</td><th scope="row">${escapeHtml(row.dishName)}</th><td>${escapeHtml(row.englishName ?? "")}</td><td>${row.quantity}</td><td>${escapeHtml(row.chinesePreparation)}</td><td>${escapeHtml(row.englishPreparation)}</td><td>${warningText(state.snapshot as ProductionListSnapshot, row)}</td></tr>`,
  );
  return `<label for="production-list-day">Planning Day</label><select id="production-list-day" data-production-list-day>${options}</select>${renderTableFrame({ caption: `${LABELS[state.selectedDay]} Production List`, headings: ["Display Group", "Chinese Dish", "English Dish", "Quantity", "Chinese Preparation", "English Preparation", "Warnings"], rows })}`;
}

/* v8 ignore start -- Playwright covers the browser adapter. */
export async function mountProductionList(
  root: ParentNode,
  execute: NetworkExecutor,
): Promise<void> {
  const container = root.querySelector<HTMLElement>("#production-list-view");
  if (container === null) return;
  let state = INITIAL_PRODUCTION_LIST_STATE;
  const render = () => {
    container.innerHTML = renderProductionList(state);
    container.setAttribute("aria-busy", state.phase === "loading" ? "true" : "false");
  };
  const dispatch = (action: ProductionListAction) => {
    state = reduceProductionList(state, action).state;
    render();
  };
  container.addEventListener("change", (event) => {
    const select = event.target as HTMLSelectElement | null;
    if (select?.dataset.productionListDay !== undefined) {
      dispatch({ type: "daySelected", day: select.value as PlanningDay });
    }
  });
  render();
  try {
    dispatch({ type: "loaded", snapshot: await execute(PRODUCTION_LIST_CONTRACT, undefined) });
  } catch {
    dispatch({ type: "failed" });
  }
}
/* v8 ignore stop */
