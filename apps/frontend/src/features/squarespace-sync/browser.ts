import { setButtonState } from "../../adapters/browser/button.js";
import { FETCH_ORDERS_CONTRACT, SYNC_CATALOG_CONTRACT } from "@lodya/core";
import type { NetworkExecutor } from "../../adapters/http/fetch-executor.js";
import { INITIAL_SYNC, retrySync, finishSync } from "./controller.js";
import { projectSync } from "./view-model.js";
import { renderFetchDetails } from "./view.js";

/* v8 ignore start -- Playwright covers the browser DOM and network adapter. */
export function mountSquarespaceSync(
  root: ParentNode,
  execute: NetworkExecutor,
  invalidate: (source: "orders" | "catalog") => void,
) {
  const banner = root.querySelector<HTMLElement>("[data-order-fetch]");
  const button = root.querySelector<HTMLButtonElement>("#retry-order-sync");
  const progress = root.querySelector<HTMLProgressElement>("#order-fetch-progress");
  const status = root.querySelector<HTMLElement>("#order-fetch-status");
  const details = root.querySelector<HTMLElement>("#order-fetch-details");
  if (!banner || !button || !progress || !status || !details)
    throw Error("Squarespace sync controls are missing.");

  let state = INITIAL_SYNC;
  let retrying = false;
  const render = () => {
    const view = projectSync(state);
    banner.toggleAttribute("data-attention", view.attention);
    setButtonState(button, { busy: retrying, disabled: !view.retry });
    button.hidden = !view.retry && !retrying;
    status.textContent = view.message;
    progress.hidden = !view.pending;
    details.innerHTML = renderFetchDetails(view.errors, view.warnings);
  };
  async function sync() {
    render();
    const [report, catalog] = await Promise.all([
      execute(FETCH_ORDERS_CONTRACT, undefined).catch(() => null),
      execute(SYNC_CATALOG_CONTRACT, {}).catch(() => null),
    ]);
    const next = finishSync(state, { report, catalog });
    retrying = false;
    state = next.state;
    render();
    if (next.invalidate) invalidate(next.invalidate);
  }
  button.addEventListener("click", () => {
    const next = retrySync(state);
    if (!next) return;
    retrying = true;
    state = next;
    void sync();
  });
  void sync();
  return (ok: boolean) => {
    state = { ...state, ledgerFailed: !ok };
    render();
  };
}
/* v8 ignore stop */
