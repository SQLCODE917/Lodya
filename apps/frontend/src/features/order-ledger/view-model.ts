import type { Order } from "@lodya/core";

import type { OrderLedgerState } from "./controller.js";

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

export type OrderLedgerViewModel = Readonly<{
  phase: OrderLedgerState["phase"];
  rows: readonly OrderLedgerRow[];
}>;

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

export function projectOrderLedgerView(state: OrderLedgerState): OrderLedgerViewModel {
  return {
    phase: state.orders.length ? "ready" : state.phase,
    rows: projectOrderLedger(state.orders),
  };
}
