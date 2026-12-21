import type { Order } from "@lodya/core";
export type OrderLedgerState = Readonly<{
  orders: readonly Order[];
  phase: "loading" | "ready" | "failed";
}>;

export type OrderLedgerAction =
  | Readonly<{ type: "loaded"; orders: readonly Order[] }>
  | Readonly<{ type: "failed" }>;

export const INITIAL_ORDER_LEDGER_STATE: OrderLedgerState = Object.freeze({
  orders: [],
  phase: "loading",
});

export function reduceOrderLedger(
  state: OrderLedgerState,
  action: OrderLedgerAction,
): OrderLedgerState {
  switch (action.type) {
    case "loaded":
      return { ...state, orders: action.orders, phase: "ready" };
    case "failed":
      return { ...state, phase: "failed" };
  }
}
