import { FETCH_ORDERS_CONTRACT, ORDER_LEDGER_CONTRACT } from "@lodya/core";
import type { NetworkExecutor } from "../../adapters/http/fetch-executor.js";
import {
  INITIAL_ORDER_LEDGER_STATE,
  reduceOrderLedger,
  type OrderLedgerAction,
} from "./controller.js";
import { renderFetchDetails, renderOrderLedger } from "./view.js";
import { projectOrderFetch, projectOrderLedgerView } from "./view-model.js";

/* v8 ignore start -- Playwright covers the browser DOM and network adapter. */
export function mountOrderLedger(
  root: ParentNode,
  execute: NetworkExecutor,
  invalidate: () => void,
) {
  const container = root.querySelector<HTMLElement>("#order-ledger-view");
  const banner = root.querySelector<HTMLElement>("[data-order-fetch]");
  const button = root.querySelector<HTMLButtonElement>("#retry-order-sync");
  const progress = root.querySelector<HTMLProgressElement>("#order-fetch-progress");
  const status = root.querySelector<HTMLElement>("#order-fetch-status");
  const details = root.querySelector<HTMLElement>("#order-fetch-details");
  if (!container || !banner || !button || !progress || !status || !details)
    throw Error("Order sync controls are missing.");
  let state = INITIAL_ORDER_LEDGER_STATE;

  const dispatch = (action: OrderLedgerAction) => {
    const previous = state;
    state = reduceOrderLedger(state, action);
    const view = projectOrderFetch(state);
    banner.toggleAttribute("data-attention", view.attention);
    button.disabled = !view.retry;
    button.hidden = !view.retry;
    status.textContent = view.message;
    progress.hidden = !view.pending;
    details.innerHTML = renderFetchDetails(view.errors, view.warnings);

    if (previous.orders !== state.orders || previous.phase !== state.phase) {
      container.innerHTML = renderOrderLedger(projectOrderLedgerView(state));
    }
  };
  async function sync() {
    if (state.intake === "pending") return;
    const retryLedger = state.phase === "failed";
    dispatch({ type: "fetching" });
    const report = await execute(FETCH_ORDERS_CONTRACT, undefined).catch(() => null);
    dispatch({ type: "finished", report });
    if (report === null || report.added > 0 || retryLedger) invalidate();
  }
  button.addEventListener("click", sync);
  const refresh = async () => {
    container.setAttribute("aria-busy", "true");
    const orders = await execute(ORDER_LEDGER_CONTRACT, undefined).catch(() => null);
    dispatch(orders === null ? { type: "failed" } : { type: "loaded", orders });
    container.setAttribute("aria-busy", "false");
    return orders !== null;
  };
  return { sync, refresh };
}
/* v8 ignore stop */
