import { ORDER_LEDGER_CONTRACT } from "@lodya/core";
import type { NetworkExecutor } from "../../adapters/http/fetch-executor.js";
import { INITIAL_ORDER_LEDGER_STATE, reduceOrderLedger } from "./controller.js";
import { renderOrderLedger } from "./view.js";
import { projectOrderLedgerView } from "./view-model.js";

/* v8 ignore start -- Playwright covers the browser DOM and network adapter. */
export function mountOrderLedger(
  root: ParentNode,
  execute: NetworkExecutor,
  onRead: (ok: boolean) => void,
) {
  const container = root.querySelector<HTMLElement>("#order-ledger-view");
  if (!container) throw Error("Order Ledger is missing.");
  let state = INITIAL_ORDER_LEDGER_STATE;
  return {
    async refresh() {
      container.setAttribute("aria-busy", "true");
      const orders = await execute(ORDER_LEDGER_CONTRACT, undefined).catch(() => null);
      state = reduceOrderLedger(
        state,
        orders === null ? { type: "failed" } : { type: "loaded", orders },
      );
      container.innerHTML = renderOrderLedger(projectOrderLedgerView(state));
      container.setAttribute("aria-busy", "false");
      onRead(orders !== null);
      return orders !== null;
    },
  };
}
/* v8 ignore stop */
