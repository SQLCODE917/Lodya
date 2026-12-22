import {
  FIRST_ORDERS,
  ORDERS_PER_PAGE,
  searchText,
  type OrderPage,
  type OrderQuery,
} from "@lodya/core";
export type OrderLedgerState = OrderPage &
  OrderQuery &
  Readonly<{
    phase: "loading" | "ready" | "failed";
  }>;
export type OrderLedgerAction =
  | Readonly<{ type: "page"; step: number }>
  | Readonly<{ type: "loaded"; result: OrderPage }>
  | Readonly<{ type: "search"; value: string }>
  | Readonly<{ type: "select"; line: number | null }>
  | Readonly<{ type: "failed" }>;

export const INITIAL_ORDER_LEDGER_STATE: OrderLedgerState = Object.freeze({
  ...FIRST_ORDERS,
  orders: [],
  total: 0,
  phase: "loading",
});

export function reduceOrderLedger(
  state: OrderLedgerState,
  action: OrderLedgerAction,
): OrderLedgerState {
  switch (action.type) {
    case "loaded": {
      const selected =
        state.selected !== null &&
        action.result.orders.some((order) =>
          order.lines.some((line) => line.sourceRow === state.selected),
        )
          ? state.selected
          : null;
      return { ...state, ...action.result, phase: "ready", selected };
    }
    case "page": {
      const page = state.page + action.step;
      if (page < 0 || page * ORDERS_PER_PAGE >= state.total) return state;
      return { ...INITIAL_ORDER_LEDGER_STATE, search: state.search, page };
    }
    case "failed":
      return { ...state, phase: "failed" };
    case "search":
      return { ...INITIAL_ORDER_LEDGER_STATE, search: searchText(action.value) };
    case "select":
      return { ...state, selected: action.line };
  }
}
