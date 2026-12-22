import { searchText, type Order } from "@lodya/core";
export const ORDERS_PER_PAGE = 50;
export type OrderLedgerState = Readonly<{
  orders: readonly Order[];
  phase: "loading" | "ready" | "failed";
  search: string;
  page: number;
  selected: number | null;
}>;
export type OrderLedgerAction =
  | Readonly<{ type: "page"; step: number }>
  | Readonly<{ type: "loaded"; orders: readonly Order[] }>
  | Readonly<{ type: "search"; value: string }>
  | Readonly<{ type: "select"; line: number | null }>
  | Readonly<{ type: "failed" }>;

export const INITIAL_ORDER_LEDGER_STATE: OrderLedgerState = Object.freeze({
  orders: [],
  phase: "loading",
  search: "",
  page: 0,
  selected: null,
});
export function matchingOrders({ orders, search }: OrderLedgerState): readonly Order[] {
  return !search
    ? orders
    : orders.filter((order) =>
        [order.orderNumber, ...order.names].some((name) => searchText(name).includes(search)),
      );
}
function clampPage(page: number, count: number) {
  return Math.max(0, Math.min(page, Math.ceil(count / ORDERS_PER_PAGE) - 1));
}
export function reduceOrderLedger(
  state: OrderLedgerState,
  action: OrderLedgerAction,
): OrderLedgerState {
  switch (action.type) {
    case "loaded": {
      const next = { ...state, orders: action.orders };
      const matches = matchingOrders(next);
      const index =
        state.selected === null
          ? -1
          : matches.findIndex((order) =>
              order.lines.some((line) => line.sourceRow === state.selected),
            );
      return {
        ...next,
        phase: "ready",
        page:
          index < 0 ? clampPage(state.page, matches.length) : Math.floor(index / ORDERS_PER_PAGE),
        selected: index < 0 ? null : state.selected,
      };
    }
    case "page":
      return {
        ...state,
        page: clampPage(state.page + action.step, matchingOrders(state).length),
        selected: null,
      };
    case "failed":
      return { ...state, phase: "failed" };
    case "search":
      return { ...state, search: searchText(action.value), page: 0, selected: null };
    case "select":
      return { ...state, selected: action.line };
  }
}
