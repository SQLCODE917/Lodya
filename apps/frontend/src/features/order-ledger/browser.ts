import { ORDER_LEDGER_CONTRACT } from "@lodya/core";

import type { NetworkExecutor } from "../../adapters/http/fetch-executor.js";
import {
  INITIAL_ORDER_LEDGER_STATE,
  reduceOrderLedger,
  type OrderLedgerAction,
} from "./controller.js";
import { renderOrderLedger } from "./view.js";
import { projectOrderLedgerView } from "./view-model.js";

/* v8 ignore start -- Playwright covers the browser DOM and network adapter. */
export async function mountOrderLedger(root: ParentNode, execute: NetworkExecutor): Promise<void> {
  const container = root.querySelector<HTMLElement>("#order-ledger-view");
  if (container === null) return;
  let state = INITIAL_ORDER_LEDGER_STATE;
  const render = () => {
    container.innerHTML = renderOrderLedger(projectOrderLedgerView(state));
    container.setAttribute("aria-busy", state.phase === "loading" ? "true" : "false");
  };
  const dispatch = (action: OrderLedgerAction) => {
    state = reduceOrderLedger(state, action);
    render();
  };
  render();
  try {
    dispatch({ type: "loaded", orders: await execute(ORDER_LEDGER_CONTRACT, undefined) });
  } catch {
    dispatch({ type: "failed" });
  }
}
/* v8 ignore stop */
