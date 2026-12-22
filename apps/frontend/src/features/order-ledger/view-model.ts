import { ORDERS_PER_PAGE, type Order, type LedgerLine } from "@lodya/core";
import { contactLabel, destinationLabel, reviewLabel } from "../../shared/presentation/delivery.js";
import type { OrderLedgerState } from "./controller.js";

const reasons = {
  MISSING_SOURCE: "No matching store purchase yet.",
  INVALID_SOURCE: "The stored purchase could not be read.",
  IDENTITY_MISMATCH: "The store purchase does not match this order.",
  AMBIGUOUS_VERSION: "Saved versions of this purchase disagree.",
  LINE_MISMATCH: "The purchased items differ from this order.",
  AMBIGUOUS_LINE: "Identical items prevent a unique match to the original lines.",
};
const display = (value: string | null | undefined) => value || "—";
export function projectOrderLedger(orders: readonly Order[]) {
  return orders.flatMap((order) =>
    order.lines.map((line) => ({
      orderNumber: order.orderNumber,
      line: line.sourceRow,
      product: line.productName ?? "Package pending",
      sku: display(line.sku),
      quantity: line.quantity === null ? "—" : String(line.quantity),
      name: display(line.contact?.name),
      phone: display(line.contact?.phone),
      role: contactLabel(line.contact?.role ?? null),
      destination: display(line.destination.address),
      source: destinationLabel(line.destination.source),
      day: line.deliveryDayNextWeek,
      date: line.healthyMealsDeliveryDate,
      tasting: line.freeTastingDeliveryDate,
      review: order.issue ? "Check purchase" : reviewLabel(line.review.map((d) => d.field)),
    })),
  );
}
export type OrderLedgerViewModel = Readonly<{
  phase: OrderLedgerState["phase"];
  rows: ReturnType<typeof projectOrderLedger>;
  filtered: boolean;
}>;
export function projectOrderLedgerView(state: OrderLedgerState) {
  const { orders, total } = state;
  const start = state.page * ORDERS_PER_PAGE;
  const end = start + orders.length;
  return {
    previous: start > 0,
    next: end < total,
    range: total > ORDERS_PER_PAGE ? `Orders ${start + 1}–${end} of ${total}` : null,
    phase: state.phase,
    rows: projectOrderLedger(orders),
    filtered: !!state.search,
  };
}

type Section = { title: string; fields: [string, string][] };
function details(order: Order, line: LedgerLine, phase: OrderLedgerState["phase"]) {
  const sections: Section[] = [
    {
      title: "Recipient",
      fields: [
        ["Name", display(line.recurringCustomerName)],
        ["Phone", display(line.recipientPhone)],
        ["Recipient email", display(line.recipientEmail)],
        ["Line address", display(line.recurringDeliveryAddress)],
      ],
    },
    {
      title: "Shipping contact",
      fields: [
        ["Name", display(order.shipping?.name)],
        ["Phone", display(order.shipping?.phone)],
        ["Shipping address", display(order.shippingAddress)],
      ],
    },
    {
      title: order.issue ? "Recorded contact" : "Purchaser",
      fields: [
        ["Name", display(order.issue ? line.contact?.name : order.purchaser?.name)],
        ["Phone", display(order.issue ? order.phone : order.purchaser?.phone)],
        ["Checkout email", display(order.customerEmail)],
        ["Billing address", display(order.billingAddress)],
      ],
    },
    {
      title: "Delivery",
      fields: [
        ["Destination", display(line.destination.address)],
        ["Source", destinationLabel(line.destination.source)],
        ["Weekday", display(line.deliveryDayNextWeek)],
        ["Healthy Meals date", display(line.healthyMealsDeliveryDate)],
        ["Tasting date", display(line.freeTastingDeliveryDate)],
        ["Due date", display(line.freeTastingDueDate)],
        ["Notes", display(line.healthyMealsNote)],
      ],
    },
    {
      title: "Purchase",
      fields: [
        ["Placed", display(order.createdOn)],
        ["Payment at import", display(order.paymentState)],
        ["Fulfillment at import", display(order.fulfillmentStatus)],
        ["Names on order", order.names.join(" · ") || "—"],
      ],
    },
  ];
  const review: Section[] = line.review.map(({ field, answers }) => ({
    title: reviewLabel([field]),
    fields: answers.map((a) => [
      `${a.source === "line" ? "Line" : "Checkout"} · ${a.label}`,
      a.text,
    ]),
  }));
  return {
    phase,
    title: `Order #${order.orderNumber} · Line ${line.sourceRow}`,
    product:
      line.productName === null
        ? "Package pending"
        : `${line.productName} · ${line.sku} × ${line.quantity}`,
    issue: order.issue ? reasons[order.issue] : null,
    review,
    sections,
  };
}
export type OrderDetails = ReturnType<typeof details>;
export function projectDetails({ selected, orders, phase }: OrderLedgerState) {
  if (selected !== null)
    for (const order of orders) {
      const line = order.lines.find((l) => l.sourceRow === selected);
      if (line) return details(order, line, phase);
    }
  return null;
}
