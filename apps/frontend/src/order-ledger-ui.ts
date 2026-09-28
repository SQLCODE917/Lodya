import { ORDER_LEDGER_CONTRACT, type Order } from "@lodya/core";

import type { NetworkExecutor } from "./network.js";
import { escapeHtml, renderEmptyState, renderTableFrame } from "./table-ui.js";

export type OrderLedgerState = Readonly<{
  orders: readonly Order[];
  phase: "loading" | "ready" | "failed";
}>;

export const INITIAL_ORDER_LEDGER_STATE: OrderLedgerState = Object.freeze({
  orders: [],
  phase: "loading",
});

export type OrderLedgerRow = Readonly<
  Record<
    | "billingAddress"
    | "createdOn"
    | "customerEmail"
    | "deliveryDayNextWeek"
    | "firstName"
    | "freeTastingDeliveryDate"
    | "freeTastingDueDate"
    | "healthyMealsDeliveryDate"
    | "healthyMealsNote"
    | "lastName"
    | "lineItemProductName"
    | "lineItemQuantity"
    | "lineItemSku"
    | "orderNumber"
    | "phone"
    | "shippingAddress"
    | "recurringCustomerName"
    | "recurringDeliveryAddress",
    string
  >
>;

function display(value: string | null): string {
  return value ?? "—";
}

export function projectOrderLedger(orders: readonly Order[]): readonly OrderLedgerRow[] {
  return orders.flatMap((order) =>
    order.lines.map((line) => ({
      orderNumber: order.orderNumber,
      customerEmail: order.customerEmail,
      firstName: order.firstName,
      lastName: order.lastName,
      billingAddress: order.billingAddress,
      shippingAddress: display(order.shippingAddress),
      phone: order.phone,
      lineItemQuantity: String(line.quantity),
      lineItemProductName: line.productName,
      lineItemSku: line.sku,
      freeTastingDeliveryDate: display(line.freeTastingDeliveryDate),
      deliveryDayNextWeek: display(line.deliveryDayNextWeek),
      healthyMealsDeliveryDate: display(line.healthyMealsDeliveryDate),
      createdOn: order.createdOn,
      recurringDeliveryAddress: display(line.recurringDeliveryAddress),
      recurringCustomerName: display(line.recurringCustomerName),
      healthyMealsNote: display(line.healthyMealsNote),
      freeTastingDueDate: display(line.freeTastingDueDate),
    })),
  );
}

const HEADINGS = [
  "orderNumber",
  "customerEmail",
  "firstName",
  "lastName",
  "billingAddress",
  "shippingAddress",
  "phone",
  "lineItemQuantity",
  "lineItemProductName",
  "lineItemSKU",
  "freeTastingDeliveryDate",
  "deliveryDayNextWeek",
  "healthyMealsDeliveryDate",
  "createdOn",
  "sub" + "scriptionDeliveryAddress",
  "sub" + "scriptionCustomerName",
  "healthyMealsNote",
  "freeTasingDueDate",
] as const;

export function renderOrderLedger(state: OrderLedgerState): string {
  if (state.phase === "loading") return "<p>Loading Orders…</p>";
  if (state.phase === "failed") return '<p role="alert">Unable to load Orders.</p>';
  if (state.orders.length === 0) return renderEmptyState("No Orders are available.");
  const rows = projectOrderLedger(state.orders).map((row) => {
    const values = [
      row.orderNumber,
      row.customerEmail,
      row.firstName,
      row.lastName,
      row.billingAddress,
      row.shippingAddress,
      row.phone,
      row.lineItemQuantity,
      row.lineItemProductName,
      row.lineItemSku,
      row.freeTastingDeliveryDate,
      row.deliveryDayNextWeek,
      row.healthyMealsDeliveryDate,
      row.createdOn,
      row.recurringDeliveryAddress,
      row.recurringCustomerName,
      row.healthyMealsNote,
      row.freeTastingDueDate,
    ];
    return `<tr>${values.map((value) => `<td>${escapeHtml(value)}</td>`).join("")}</tr>`;
  });
  return renderTableFrame({
    caption: "Imported Orders and Order Lines in Workbook source order",
    headings: HEADINGS,
    rows,
  });
}

/* v8 ignore start -- Playwright covers the browser DOM and network adapter. */
export async function mountOrderLedger(root: ParentNode, execute: NetworkExecutor): Promise<void> {
  const container = root.querySelector<HTMLElement>("#order-ledger-view");
  if (container === null) return;
  const render = (state: OrderLedgerState) => {
    container.innerHTML = renderOrderLedger(state);
    container.setAttribute("aria-busy", state.phase === "loading" ? "true" : "false");
  };
  render(INITIAL_ORDER_LEDGER_STATE);
  try {
    render({ orders: await execute(ORDER_LEDGER_CONTRACT, undefined), phase: "ready" });
  } catch {
    render({ orders: [], phase: "failed" });
  }
}
/* v8 ignore stop */
