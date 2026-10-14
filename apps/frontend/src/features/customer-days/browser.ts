import { LIST_CUSTOMERS_CONTRACT, UPDATE_CUSTOMER_CONTRACT, type PlanningDay } from "@lodya/core";

import type { NetworkExecutor } from "../../adapters/http/fetch-executor.js";
import { createSaveExecutor } from "../../adapters/http/save-executor.js";
import {
  INITIAL_CUSTOMER_DAYS_STATE,
  reduceCustomerDays,
  type CustomerDaysAction,
  type CustomerDaysEffect,
} from "./controller.js";
import { renderCustomerDays } from "./view.js";
import { projectCustomerDays } from "./view-model.js";

/* v8 ignore start -- Playwright covers the browser adapter. */
export async function mountCustomerDays(root: ParentNode, execute: NetworkExecutor): Promise<void> {
  const container = root.querySelector<HTMLElement>("#customer-days-view");
  if (container === null) return;
  let state = INITIAL_CUSTOMER_DAYS_STATE;
  const save = createSaveExecutor(execute);
  const render = () => {
    container.innerHTML = renderCustomerDays(projectCustomerDays(state));
    container.setAttribute("aria-busy", state.phase === "loading" ? "true" : "false");
  };
  const run = async (effects: readonly CustomerDaysEffect[]) => {
    for (const effect of effects) {
      try {
        if (effect.type === "load")
          dispatch({
            type: "loaded",
            customers: await execute(LIST_CUSTOMERS_CONTRACT, undefined),
          });
        else {
          const ack = await save(UPDATE_CUSTOMER_CONTRACT, effect.customer);
          if (ack.outcome === "completed") dispatch({ type: "saveCompleted", result: ack.result });
        }
      } catch {
        dispatch({ type: "failed" });
      }
    }
  };
  const dispatch = (action: CustomerDaysAction, rerender = true) => {
    const transition = reduceCustomerDays(state, action);
    state = transition.state;
    if (rerender) render();
    void run(transition.effects);
  };
  container.addEventListener("input", (event) => {
    const input = event.target as HTMLInputElement | null;
    const nameId = input?.dataset.customerName;
    if (nameId !== undefined) {
      dispatch({ type: "nameChanged", customerId: nameId, value: input?.value ?? "" }, false);
      return;
    }
    const customerId = input?.dataset.customerDay;
    const day = input?.dataset.planningDay as PlanningDay | undefined;
    if (customerId !== undefined && day !== undefined) {
      dispatch({ type: "dayChanged", customerId, day, value: input?.value ?? "" }, false);
    }
  });
  container.addEventListener("submit", (event) => {
    event.preventDefault();
    const submitter = (event as SubmitEvent).submitter as HTMLElement | null;
    const customerId = submitter?.dataset.saveCustomer;
    if (customerId !== undefined) dispatch({ type: "saveRequested", customerId });
  });
  render();
  await run([{ type: "load" }]);
}
/* v8 ignore stop */
