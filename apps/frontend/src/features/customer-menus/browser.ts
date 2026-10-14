import { CUSTOMER_MENUS_CONTRACT, type PlanningDay } from "@lodya/core";

import type { NetworkExecutor } from "../../adapters/http/fetch-executor.js";
import {
  INITIAL_CUSTOMER_MENUS_STATE,
  reduceCustomerMenus,
  type CustomerMenusAction,
} from "./controller.js";
import { renderCustomerMenus } from "./view.js";
import { projectCustomerMenus } from "./view-model.js";

/* v8 ignore start -- Playwright covers the browser adapter. */
export async function mountCustomerMenus(
  root: ParentNode,
  execute: NetworkExecutor,
): Promise<{ refresh(): Promise<boolean> } | null> {
  const container = root.querySelector<HTMLElement>("#customer-menus-view");
  if (container === null) return null;
  let state = INITIAL_CUSTOMER_MENUS_STATE;
  const render = () => {
    container.innerHTML = renderCustomerMenus(projectCustomerMenus(state));
    container.setAttribute("aria-busy", state.phase === "loading" ? "true" : "false");
  };
  const dispatch = (action: CustomerMenusAction) => {
    state = reduceCustomerMenus(state, action);
    render();
  };
  container.addEventListener("change", (event) => {
    const select = event.target as HTMLSelectElement | null;
    if (select?.dataset.customerMenuDay !== undefined) {
      dispatch({ type: "daySelected", day: select.value as PlanningDay });
    }
  });
  render();
  let refreshing = false;
  const refresh = async (): Promise<boolean> => {
    if (refreshing) return false;
    refreshing = true;
    try {
      dispatch({ type: "loaded", snapshot: await execute(CUSTOMER_MENUS_CONTRACT, undefined) });
      return true;
    } catch {
      dispatch({ type: "failed" });
      return false;
    } finally {
      refreshing = false;
    }
  };
  await refresh();
  return { refresh };
}
/* v8 ignore stop */
