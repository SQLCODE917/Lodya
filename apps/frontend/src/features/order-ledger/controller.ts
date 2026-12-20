import type { Order, OrderFetchReport } from "@lodya/core";

export type OrderLedgerState = Readonly<{
  orders: readonly Order[];
  phase: "loading" | "ready" | "failed";
  intake?: "pending" | { report: OrderFetchReport | null; refreshFailed: boolean };
}>;

export type OrderLedgerAction =
  | Readonly<{ type: "loaded"; orders: readonly Order[] }>
  | Readonly<{ type: "failed" }>
  | Readonly<{ type: "fetching" }>
  | Readonly<{
      type: "finished";
      report: OrderFetchReport | null;
      orders: readonly Order[] | null;
    }>;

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
      return { orders: action.orders, phase: "ready" };
    case "failed":
      return { ...state, phase: "failed" };
    case "fetching":
      return { ...state, intake: "pending" };
    case "finished":
      return {
        orders: action.orders ?? state.orders,
        phase: action.orders === null ? state.phase : "ready",
        intake: { report: action.report, refreshFailed: action.orders === null },
      };
  }
}
