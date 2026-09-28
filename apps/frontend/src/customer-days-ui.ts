import {
  LIST_CUSTOMERS_CONTRACT,
  PLANNING_DAYS,
  UPDATE_CUSTOMER_CONTRACT,
  type Customer,
  type PlanningDay,
  type UpdateCustomerResult,
} from "@lodya/core";
import type { NetworkExecutor } from "./network.js";
import { escapeHtml, renderEmptyState, renderTableFrame } from "./table-ui.js";

export type CustomerDaysState = Readonly<{
  customers: readonly Customer[];
  phase: "loading" | "ready" | "saving" | "failed";
  message: string | null;
}>;
export type CustomerDaysAction =
  | Readonly<{ type: "loaded"; customers: readonly Customer[] }>
  | Readonly<{ type: "failed" }>
  | Readonly<{ type: "nameChanged"; customerId: string; value: string }>
  | Readonly<{ type: "dayChanged"; customerId: string; day: PlanningDay; value: string }>
  | Readonly<{ type: "saveRequested"; customerId: string }>
  | Readonly<{ type: "saveCompleted"; result: UpdateCustomerResult }>;
export type CustomerDaysEffect =
  | Readonly<{ type: "load" }>
  | Readonly<{ type: "save"; customer: Customer }>;
export const INITIAL_CUSTOMER_DAYS_STATE: CustomerDaysState = Object.freeze({
  customers: [],
  phase: "loading",
  message: null,
});
export function reduceCustomerDays(
  state: CustomerDaysState,
  action: CustomerDaysAction,
): Readonly<{ state: CustomerDaysState; effects: readonly CustomerDaysEffect[] }> {
  if (action.type === "loaded")
    return { state: { customers: action.customers, phase: "ready", message: null }, effects: [] };
  if (action.type === "failed")
    return {
      state: { ...state, phase: "failed", message: "Unable to load Customer Meal Plan Days." },
      effects: [],
    };
  if (action.type === "nameChanged")
    return {
      state: {
        ...state,
        customers: state.customers.map((customer) =>
          customer.customerId === action.customerId
            ? { ...customer, displayName: action.value }
            : customer,
        ),
        message: null,
      },
      effects: [],
    };
  if (action.type === "dayChanged")
    return {
      state: {
        ...state,
        customers: state.customers.map((customer) =>
          customer.customerId === action.customerId
            ? {
                ...customer,
                days: {
                  ...customer.days,
                  [action.day]: action.value === "" ? null : Number(action.value),
                },
              }
            : customer,
        ),
        message: null,
      },
      effects: [],
    };
  if (action.type === "saveRequested") {
    const customer = state.customers.find(({ customerId }) => customerId === action.customerId);
    return customer === undefined
      ? { state, effects: [] }
      : {
          state: { ...state, phase: "saving", message: "Saving…" },
          effects: [{ type: "save", customer }],
        };
  }
  if (action.type === "saveCompleted") {
    const result = action.result;
    if (result.outcome === "invalid")
      return {
        state: {
          ...state,
          phase: "ready",
          message: result.diagnostics.map(({ message }) => message).join(" "),
        },
        effects: [],
      };
    if (result.outcome === "not_found")
      return {
        state: { ...state, phase: "ready", message: "The selected Customer no longer exists." },
        effects: [],
      };
    return {
      state: {
        customers: state.customers.map((customer) =>
          customer.customerId === result.customer.customerId ? result.customer : customer,
        ),
        phase: "ready",
        message: "Customer Meal Plan Days saved.",
      },
      effects: [],
    };
  }
  return { state, effects: [] };
}

const LABELS: Record<PlanningDay, string> = {
  monday: "Monday",
  tuesday: "Tuesday",
  wednesday: "Wednesday",
  thursday: "Thursday",
  friday: "Friday",
  saturday: "Saturday",
  sunday: "Sunday",
  nextMonday: "Next Monday",
};
export function renderCustomerDays(state: CustomerDaysState): string {
  if (state.phase === "loading") return "<p>Loading Customer Meal Plan Days…</p>";
  if (state.phase === "failed")
    return `<p role="alert">${escapeHtml(state.message ?? "Unable to load Customer Meal Plan Days.")}</p>`;
  if (state.customers.length === 0) return renderEmptyState("No Customers are available.");
  const rows = state.customers.map(
    (customer) =>
      `<tr><th scope="row"><input aria-label="Customer name ${escapeHtml(customer.customerId)}" data-customer-name="${escapeHtml(customer.customerId)}" value="${escapeHtml(customer.displayName)}"></th>${PLANNING_DAYS.map((day) => `<td><input type="number" min="1" step="1" aria-label="${LABELS[day]} for ${escapeHtml(customer.displayName)}" data-customer-day="${escapeHtml(customer.customerId)}" data-planning-day="${day}" value="${customer.days[day] ?? ""}"></td>`).join("")}<td><button type="submit" data-save-customer="${escapeHtml(customer.customerId)}">Save</button></td></tr>`,
  );
  return `<p data-customer-message aria-live="polite">${escapeHtml(state.message ?? "")}</p><form data-customer-days-form>${renderTableFrame({ caption: "Customer Meal Plan Days", headings: ["Customer", ...PLANNING_DAYS.map((day) => LABELS[day]), "Action"], rows })}</form>`;
}

/* v8 ignore start -- Playwright covers the browser adapter. */
export async function mountCustomerDays(root: ParentNode, execute: NetworkExecutor): Promise<void> {
  const container = root.querySelector<HTMLElement>("#customer-days-view");
  if (container === null) return;
  let state = INITIAL_CUSTOMER_DAYS_STATE;
  const render = () => {
    container.innerHTML = renderCustomerDays(state);
    container.setAttribute("aria-busy", state.phase === "loading" ? "true" : "false");
  };
  const run = async (effects: readonly CustomerDaysEffect[]) => {
    for (const effect of effects) {
      try {
        dispatch(
          effect.type === "load"
            ? { type: "loaded", customers: await execute(LIST_CUSTOMERS_CONTRACT, undefined) }
            : {
                type: "saveCompleted",
                result: await execute(UPDATE_CUSTOMER_CONTRACT, effect.customer),
              },
        );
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
    if (customerId !== undefined && day !== undefined)
      dispatch({ type: "dayChanged", customerId, day, value: input?.value ?? "" }, false);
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
