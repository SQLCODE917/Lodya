import type { IncomingOrder } from "@lodya/core";
import { array, object, optional, OrderInputError, quantity, text } from "./input.js";

function exactFields(input: Record<string, unknown>, mapped: object, path: string) {
  if (Object.keys(input).some((key) => !Object.hasOwn(mapped, key)))
    throw new OrderInputError(`${path}.unknownField`);
}

export function manualOrder(input: unknown): IncomingOrder {
  const value = object(input, "order");
  const firstName = text(value.firstName, "firstName");
  if (!firstName.trim()) throw new OrderInputError("firstName");
  const order = {
    orderNumber: text(value.orderNumber, "orderNumber"),
    createdOn: text(value.createdOn, "createdOn"),
    firstName,
    lastName: optional(value.lastName, "lastName") ?? "",
    customerEmail: optional(value.customerEmail, "customerEmail") ?? "",
    billingAddress: optional(value.billingAddress, "billingAddress") ?? "",
    shippingAddress: optional(value.shippingAddress, "shippingAddress"),
    phone: optional(value.phone, "phone") ?? "",
    lines: array(value.lines, "lines").map((item, i) => {
      const path = `lines[${i}]`;
      const raw = object(item, path);
      const field = (key: string) => optional(raw[key], `${path}.${key}`);
      const line = {
        sku: text(raw.sku, `${path}.sku`),
        productName: text(raw.productName, `${path}.productName`),
        quantity: quantity(raw.quantity, `${path}.quantity`),
        freeTastingDeliveryDate: field("freeTastingDeliveryDate"),
        deliveryDayNextWeek: field("deliveryDayNextWeek"),
        healthyMealsDeliveryDate: field("healthyMealsDeliveryDate"),
        recurringDeliveryAddress: field("recurringDeliveryAddress"),
        recurringCustomerName: field("recurringCustomerName"),
        healthyMealsNote: field("healthyMealsNote"),
        freeTastingDueDate: field("freeTastingDueDate"),
      };
      exactFields(raw, line, path);
      return line;
    }),
  };
  exactFields(value, order, "order");
  return order;
}
