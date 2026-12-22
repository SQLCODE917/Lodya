import { resolveDestination, type IncomingOrder } from "@lodya/core";
import { array, object, optional, OrderInputError, quantity, text } from "./input.js";

function receiptFields(input: unknown, path: string, allowed: readonly string[]) {
  const value = object(input, path);
  if (Object.keys(value).some((key) => !allowed.includes(key)))
    throw new OrderInputError(`${path}.unknownField`);
  return value;
}

export function manualOrder(input: unknown): IncomingOrder {
  const value = receiptFields(input, "order", [
    "orderNumber",
    "createdOn",
    "firstName",
    "lastName",
    "customerEmail",
    "phone",
    "billingAddress",
    "shippingAddress",
    "lines",
  ]);
  const firstName = text(value.firstName, "firstName").trim();
  if (!firstName) throw new OrderInputError("firstName");
  const field = (key: string) => optional(value[key], key)?.trim() || null;
  const shippingAddress = field("shippingAddress");
  return {
    origin: { kind: "manual" },
    orderNumber: text(value.orderNumber, "orderNumber"),
    createdOn: text(value.createdOn, "createdOn"),
    purchaser: {
      firstName,
      lastName: field("lastName"),
      email: field("customerEmail"),
      phone: field("phone"),
      address: field("billingAddress"),
    },
    shipping: shippingAddress
      ? { address: shippingAddress, firstName: null, lastName: null, phone: null }
      : null,
    lines: array(value.lines, "lines").map((item, i) => {
      const path = `lines[${i}]`;
      const raw = receiptFields(item, path, [
        "sku",
        "productName",
        "quantity",
        "freeTastingDeliveryDate",
        "deliveryDayNextWeek",
        "healthyMealsDeliveryDate",
        "recurringDeliveryAddress",
        "recurringCustomerName",
        "healthyMealsNote",
        "freeTastingDueDate",
      ]);
      const field = (key: string) => optional(raw[key], `${path}.${key}`);
      const name = field("recurringCustomerName")?.trim() || null;
      const address = field("recurringDeliveryAddress")?.trim() || null;
      return {
        provider: null,
        delivery: null,
        destination: resolveDestination(address ? [address] : [], shippingAddress),
        recipient: name || address ? { name, address, phone: null, email: null } : null,
        sku: text(raw.sku, `${path}.sku`),
        productName: text(raw.productName, `${path}.productName`),
        quantity: quantity(raw.quantity, `${path}.quantity`),
        freeTastingDeliveryDate: field("freeTastingDeliveryDate"),
        deliveryDayNextWeek: field("deliveryDayNextWeek"),
        healthyMealsDeliveryDate: field("healthyMealsDeliveryDate"),
        healthyMealsNote: field("healthyMealsNote"),
        freeTastingDueDate: field("freeTastingDueDate"),
      };
    }),
  };
}
