import {
  CUSTOMER_MENUS_CONTRACT,
  PLANNING_DAYS,
  type CustomerMenu,
  type CustomerMenusSnapshot,
  type PlanningDay,
} from "@lodya/core";

import type { NetworkExecutor } from "./network.js";
import { escapeHtml, renderEmptyState, renderTableFrame } from "./table-ui.js";

export type CustomerMenusState = Readonly<{
  snapshot: CustomerMenusSnapshot | null;
  selectedDay: PlanningDay;
  phase: "loading" | "ready" | "failed";
}>;

export type CustomerMenusAction =
  | Readonly<{ type: "loaded"; snapshot: CustomerMenusSnapshot }>
  | Readonly<{ type: "daySelected"; day: PlanningDay }>
  | Readonly<{ type: "failed" }>;

export type CustomerMenusEffect = Readonly<{ type: "load" }>;

export const INITIAL_CUSTOMER_MENUS_STATE: CustomerMenusState = Object.freeze({
  snapshot: null,
  selectedDay: "monday",
  phase: "loading",
});

export function reduceCustomerMenus(
  state: CustomerMenusState,
  action: CustomerMenusAction,
): Readonly<{ state: CustomerMenusState; effects: readonly CustomerMenusEffect[] }> {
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

function renderItems(menu: CustomerMenu): string {
  if (menu.items.length === 0) return "<span>No dishes</span>";
  return `<ol>${menu.items
    .map(
      (item) =>
        `<li data-menu-position="${item.position}">${escapeHtml(item.dishName)}${item.recipeSourceKey === null ? ' <small role="status">Missing Recipe</small>' : ""}</li>`,
    )
    .join("")}</ol>`;
}

export function renderCustomerMenus(state: CustomerMenusState): string {
  if (state.phase === "loading") return "<p>Loading Customer Menus…</p>";
  if (state.phase === "failed" || state.snapshot === null) {
    return '<p role="alert">Unable to load Customer Menus.</p>';
  }
  const menus = state.snapshot.menus[state.selectedDay];
  if (menus.length === 0) return renderEmptyState("No Customer Menus are available.");
  const rows = menus.map(
    (menu) =>
      `<tr><th scope="row">${escapeHtml(menu.displayName)}</th><td>${menu.mealPlanDay === null ? "Skipped" : `Day ${menu.mealPlanDay}`}</td><td>${renderItems(menu)}</td></tr>`,
  );
  const options = PLANNING_DAYS.map(
    (day) =>
      `<option value="${day}"${day === state.selectedDay ? " selected" : ""}>${LABELS[day]}</option>`,
  ).join("");
  return `<label for="customer-menu-day">Planning Day</label><select id="customer-menu-day" data-customer-menu-day>${options}</select>${renderTableFrame({ caption: `${LABELS[state.selectedDay]} Customer Menus`, headings: ["Customer", "Meal Plan Day", "Dishes"], rows })}`;
}

/* v8 ignore start -- Playwright covers the browser adapter. */
export async function mountCustomerMenus(
  root: ParentNode,
  execute: NetworkExecutor,
): Promise<void> {
  const container = root.querySelector<HTMLElement>("#customer-menus-view");
  if (container === null) return;
  let state = INITIAL_CUSTOMER_MENUS_STATE;
  const render = () => {
    container.innerHTML = renderCustomerMenus(state);
    container.setAttribute("aria-busy", state.phase === "loading" ? "true" : "false");
  };
  const dispatch = (action: CustomerMenusAction) => {
    state = reduceCustomerMenus(state, action).state;
    render();
  };
  container.addEventListener("change", (event) => {
    const select = event.target as HTMLSelectElement | null;
    if (select?.dataset.customerMenuDay !== undefined) {
      dispatch({ type: "daySelected", day: select.value as PlanningDay });
    }
  });
  render();
  try {
    dispatch({ type: "loaded", snapshot: await execute(CUSTOMER_MENUS_CONTRACT, undefined) });
  } catch {
    dispatch({ type: "failed" });
  }
}
/* v8 ignore stop */
