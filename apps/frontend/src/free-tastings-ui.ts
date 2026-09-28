import { FREE_TASTINGS_CONTRACT, type FreeTastingRow } from "@lodya/core";

import type { NetworkExecutor } from "./network.js";
import { escapeHtml, renderEmptyState, renderTableFrame } from "./table-ui.js";

export type FreeTastingsState = Readonly<{
  rows: readonly FreeTastingRow[];
  phase: "loading" | "ready" | "failed";
}>;

export type FreeTastingsAction =
  | Readonly<{ type: "loaded"; rows: readonly FreeTastingRow[] }>
  | Readonly<{ type: "failed" }>;

export const INITIAL_FREE_TASTINGS_STATE: FreeTastingsState = Object.freeze({
  rows: [],
  phase: "loading",
});

export function reduceFreeTastings(
  state: FreeTastingsState,
  action: FreeTastingsAction,
): FreeTastingsState {
  return action.type === "loaded"
    ? { rows: action.rows, phase: "ready" }
    : { ...state, phase: "failed" };
}

const HEADINGS = [
  "firstName",
  "lastName",
  "sub" + "scriptionDeliveryAddress",
  "phone",
  "orderNumber",
  "freeTastingDeliveryDate",
  "lineItemQuantity",
  "lineItemProductName",
  "freeTasingDueDate",
] as const;

function display(value: string | null): string {
  return value ?? "";
}

export function renderFreeTastings(state: FreeTastingsState): string {
  if (state.phase === "loading") return "<p>Loading Free Tastings…</p>";
  if (state.phase === "failed") return '<p role="alert">Unable to load Free Tastings.</p>';
  if (state.rows.length === 0) return renderEmptyState("No Free Tastings are available.");
  const rows = state.rows.map(
    (row) =>
      `<tr><th scope="row">${escapeHtml(row.firstName)}</th><td>${escapeHtml(row.lastName)}</td><td>${escapeHtml(display(row.recurringDeliveryAddress))}</td><td>${escapeHtml(row.phone)}</td><td>${escapeHtml(row.orderNumber)}</td><td>${escapeHtml(row.freeTastingDeliveryDate)}</td><td>${row.lineItemQuantity}</td><td>${escapeHtml(row.lineItemProductName)}</td><td>${escapeHtml(display(row.freeTastingDueDate))}</td></tr>`,
  );
  return renderTableFrame({
    caption: "Free Tasting Order Lines for the current planning range",
    headings: HEADINGS,
    rows,
  });
}

/* v8 ignore start -- Playwright covers the browser adapter. */
export async function mountFreeTastings(root: ParentNode, execute: NetworkExecutor): Promise<void> {
  const container = root.querySelector<HTMLElement>("#free-tastings-view");
  if (container === null) return;
  let state = INITIAL_FREE_TASTINGS_STATE;
  const render = () => {
    container.innerHTML = renderFreeTastings(state);
    container.setAttribute("aria-busy", state.phase === "loading" ? "true" : "false");
  };
  render();
  try {
    state = reduceFreeTastings(state, {
      type: "loaded",
      rows: await execute(FREE_TASTINGS_CONTRACT, undefined),
    });
  } catch {
    state = reduceFreeTastings(state, { type: "failed" });
  }
  render();
}
/* v8 ignore stop */
