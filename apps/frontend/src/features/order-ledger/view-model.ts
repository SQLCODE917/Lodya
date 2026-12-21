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

export function projectOrderFetch(state: OrderLedgerState) {
  const pending = state.intake === "pending";
  const result = pending ? undefined : state.intake;
  const report = result?.report;
  const messages: string[] = [];
  if (pending) messages.push("Fetching orders from Squarespace…");
  if (report === null) messages.push("Could not confirm the fetch. Try again.");
  if (report) {
    if (report.failure === "SQUARESPACE_API_KEY required") {
      messages.push(
        "Orders are local only. Set SQUARESPACE_API_KEY in .local/squarespace.env and restart Lodya.",
      );
    } else {
      if (report.failure) messages.push(`Fetch interrupted. ${report.failure}. Try again.`);
      const added =
        report.added === 0 && !report.failure && !report.errors.length
          ? "No new orders"
          : `${report.added} ${report.added === 1 ? "order" : "orders"} added`;
      const counts = [`Squarespace · ${added}`];
      if (report.existing) counts.push(`${report.existing} already saved`);
      if (report.testOrders > 0)
        counts.push(
          `${report.testOrders} test ${report.testOrders === 1 ? "order" : "orders"} skipped`,
        );
      messages.push(counts.join(" · "));
    }
  }
  if (!pending && state.phase === "failed")
    messages.push("Could not refresh the ledger. Retry the sync.");
  const missingKey = report?.failure === "SQUARESPACE_API_KEY required";
  const attention =
    !pending &&
    (state.phase === "failed" || report === null || !!report?.failure || !!report?.errors.length);
  if (report?.errors.length) messages.push("Some purchases could not be imported.");
  return {
    pending,
    attention,
    retry: attention && (!missingKey || state.phase === "failed"),
    message: messages.join(" "),
    errors: report?.errors ?? [],
    warnings: report?.warnings ?? [],
  };
}
