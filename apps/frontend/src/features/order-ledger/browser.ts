import { ORDER_LEDGER_CONTRACT } from "@lodya/core";
import type { NetworkExecutor } from "../../adapters/http/fetch-executor.js";
import { INITIAL_ORDER_LEDGER_STATE, reduceOrderLedger } from "./controller.js";
import { renderOrderLedger, renderDetails } from "./view.js";
import { projectOrderLedgerView, projectDetails } from "./view-model.js";

/* v8 ignore start -- Playwright covers the browser DOM and network adapter. */
export function mountOrderLedger(
  root: ParentNode,
  execute: NetworkExecutor,
  onRead: (ok: boolean) => void,
) {
  const container = root.querySelector<HTMLElement>("#order-ledger-view");
  const search = root.querySelector<HTMLInputElement>("[data-ledger-search] input");
  const count = root.querySelector<HTMLOutputElement>("[data-ledger-search] output");
  const previous = root.querySelector<HTMLButtonElement>('[data-page-step="-1"]');
  const next = root.querySelector<HTMLButtonElement>('[data-page-step="1"]');
  const dialog = root.querySelector<HTMLDialogElement>("[data-order-dialog]");
  const body = dialog?.querySelector("div");
  if (!container || !search || !dialog || !body || !count || !previous || !next)
    throw Error("Order Ledger is missing.");
  let state = INITIAL_ORDER_LEDGER_STATE;
  const showDetails = () => {
    const details = projectDetails(state);
    if (!details) {
      dialog.close();
      return;
    }
    body.innerHTML = renderDetails(details);
    if (!dialog.open) dialog.showModal();
  };
  const render = () => {
    const view = projectOrderLedgerView(state);
    const focus = container.querySelector<HTMLElement>("button:focus")?.dataset.openLine;
    container.innerHTML = renderOrderLedger(view);
    previous.hidden = next.hidden = !view.range;
    previous.disabled = !view.previous;
    next.disabled = !view.next;
    count.value =
      view.range ?? `${view.rows.length} order ${view.rows.length === 1 ? "line" : "lines"}`;
    if (focus)
      container
        .querySelector<HTMLElement>(`[data-open-line="${focus}"]`)
        ?.focus({ preventScroll: true });
    if (dialog.open) showDetails();
  };
  for (const button of [previous, next])
    button.addEventListener("click", () => {
      state = reduceOrderLedger(state, { type: "page", step: Number(button.dataset.pageStep) });
      render();
      if (button.disabled) (button === previous ? next : previous).focus();
    });
  search.form?.addEventListener("submit", (e) => e.preventDefault());
  search.addEventListener("input", () => {
    state = reduceOrderLedger(state, { type: "search", value: search.value });
    render();
  });
  container.addEventListener("click", (event) => {
    const line = event.target instanceof HTMLElement ? event.target.dataset.openLine : null;
    if (!line) return;
    state = reduceOrderLedger(state, { type: "select", line: Number(line) });
    showDetails();
  });
  dialog.querySelector("button")?.addEventListener("click", () => dialog.close());
  dialog.addEventListener("close", () => {
    container
      .querySelector<HTMLElement>(`[data-open-line="${state.selected}"]`)
      ?.focus({ preventScroll: true });
    state = reduceOrderLedger(state, { type: "select", line: null });
    body.replaceChildren();
  });
  return {
    replacePending: true,
    async refresh(current: () => boolean) {
      container.setAttribute("aria-busy", "true");
      const orders = await execute(ORDER_LEDGER_CONTRACT, undefined).catch(() => null);
      if (!current()) return false;
      state = reduceOrderLedger(
        state,
        orders === null ? { type: "failed" } : { type: "loaded", orders },
      );
      render();
      container.setAttribute("aria-busy", "false");
      onRead(orders !== null);
      return orders !== null;
    },
  };
}
/* v8 ignore stop */
