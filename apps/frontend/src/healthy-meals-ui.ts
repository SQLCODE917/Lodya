import { HEALTHY_MEALS_CONTRACT, type HealthyMealRow } from "@lodya/core";

import type { NetworkExecutor } from "./network.js";
import { escapeHtml, renderEmptyState, renderTableFrame } from "./table-ui.js";

export type HealthyMealsState = Readonly<{
  rows: readonly HealthyMealRow[];
  phase: "loading" | "ready" | "failed";
}>;

export type HealthyMealsAction =
  | Readonly<{ type: "loaded"; rows: readonly HealthyMealRow[] }>
  | Readonly<{ type: "failed" }>;

export const INITIAL_HEALTHY_MEALS_STATE: HealthyMealsState = Object.freeze({
  rows: [],
  phase: "loading",
});

export function reduceHealthyMeals(
  state: HealthyMealsState,
  action: HealthyMealsAction,
): HealthyMealsState {
  return action.type === "loaded"
    ? { rows: action.rows, phase: "ready" }
    : { ...state, phase: "failed" };
}

const HEADINGS = [
  "firstName",
  "lastName",
  "shippingAddress",
  "phone",
  "orderNumber",
  "healthyMealsDeliveryDate",
  "healthyMealsNote",
  "lineItemProductName",
  "lineItemQuantity",
] as const;

function display(value: string | null): string {
  return value ?? "";
}

export function renderHealthyMeals(state: HealthyMealsState): string {
  if (state.phase === "loading") return "<p>Loading Healthy Meals…</p>";
  if (state.phase === "failed") return '<p role="alert">Unable to load Healthy Meals.</p>';
  if (state.rows.length === 0) return renderEmptyState("No Healthy Meal Orders are available.");
  const rows = state.rows.map(
    (row) =>
      `<tr><th scope="row">${escapeHtml(row.firstName)}</th><td>${escapeHtml(row.lastName)}</td><td>${escapeHtml(display(row.shippingAddress))}</td><td>${escapeHtml(row.phone)}</td><td>${escapeHtml(row.orderNumber)}</td><td>${escapeHtml(display(row.healthyMealsDeliveryDate))}</td><td>${escapeHtml(display(row.healthyMealsNote))}</td><td>${escapeHtml(row.lineItemProductName)}</td><td>${row.lineItemQuantity}</td></tr>`,
  );
  return renderTableFrame({
    caption: "Healthy Meal Order Lines for the current planning range",
    headings: HEADINGS,
    rows,
  });
}

/* v8 ignore start -- Playwright covers the browser adapter. */
export async function mountHealthyMeals(root: ParentNode, execute: NetworkExecutor): Promise<void> {
  const container = root.querySelector<HTMLElement>("#healthy-meals-view");
  if (container === null) return;
  let state = INITIAL_HEALTHY_MEALS_STATE;
  const render = () => {
    container.innerHTML = renderHealthyMeals(state);
    container.setAttribute("aria-busy", state.phase === "loading" ? "true" : "false");
  };
  render();
  try {
    state = reduceHealthyMeals(state, {
      type: "loaded",
      rows: await execute(HEALTHY_MEALS_CONTRACT, undefined),
    });
  } catch {
    state = reduceHealthyMeals(state, { type: "failed" });
  }
  render();
}
/* v8 ignore stop */
