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
export async function mountOrderLedger(
  root: ParentNode,
  execute: NetworkExecutor,
  invalidate: () => void,
): Promise<void> {
  const container = root.querySelector<HTMLElement>("#order-ledger-view");
  const button = root.querySelector<HTMLButtonElement>("#fetch-orders");
  const progress = root.querySelector<HTMLProgressElement>("#order-fetch-progress");
  const status = root.querySelector<HTMLElement>("#order-fetch-status");
  const details = root.querySelector<HTMLElement>("#order-fetch-details");
  if (!container || !button || !progress || !status || !details) return;
  let state = INITIAL_ORDER_LEDGER_STATE;

  const dispatch = (action: OrderLedgerAction) => {
    const previous = state;
    state = reduceOrderLedger(state, action);
    const view = projectOrderFetch(state);
    button.disabled = view.disabled;
    status.textContent = view.message;
    progress.hidden = !view.pending;
    details.innerHTML = renderFetchDetails(view.errors, view.warnings);
    container.setAttribute("aria-busy", String(view.disabled));
    if (previous.orders !== state.orders || previous.phase !== state.phase) {
      container.innerHTML = renderOrderLedger(projectOrderLedgerView(state));
    }
  };
  const load = () => execute(ORDER_LEDGER_CONTRACT, undefined).catch(() => null);
  button.addEventListener("click", async () => {
    if (button.disabled) return;
    dispatch({ type: "fetching" });
    const report = await execute(FETCH_ORDERS_CONTRACT, undefined).catch(() => null);
    invalidate();
    dispatch({ type: "finished", report, orders: await load() });
  });
  const orders = await load();
  dispatch(orders === null ? { type: "failed" } : { type: "loaded", orders });
}
/* v8 ignore stop */
