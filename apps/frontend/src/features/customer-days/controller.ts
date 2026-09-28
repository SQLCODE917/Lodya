import type { Customer, PlanningDay, UpdateCustomerResult } from "@lodya/core";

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
  if (action.type === "loaded") {
    return { state: { customers: action.customers, phase: "ready", message: null }, effects: [] };
  }
  if (action.type === "failed") {
    return {
      state: { ...state, phase: "failed", message: "Unable to load Customer Meal Plan Days." },
      effects: [],
    };
  }
  if (action.type === "nameChanged") {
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
  }
  if (action.type === "dayChanged") {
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
  }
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
    if (result.outcome === "invalid") {
      return {
        state: {
          ...state,
          phase: "ready",
          message: result.diagnostics.map(({ message }) => message).join(" "),
        },
        effects: [],
      };
    }
    if (result.outcome === "not_found") {
      return {
        state: { ...state, phase: "ready", message: "The selected Customer no longer exists." },
        effects: [],
      };
    }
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
