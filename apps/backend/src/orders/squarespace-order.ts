import { validOrderTime, type IncomingOrder } from "@lodya/core";
import { array, object, optional, OrderInputError, quantity, text } from "./input.js";
import { purchaseDate, tastingDate, nextWeek } from "./delivery-dates.js";

function fields(input: unknown, path: string) {
  const entries = array(input ?? [], path).map((item) => object(item, path));
  return (label: string) =>
    optional(entries.find((item) => item.label === label)?.value, path) || null;
}

function address(input: unknown, path: string) {
  const value = object(input ?? {}, path);
  const field = (key: string) => optional(value[key], `${path}.${key}`);
  const street = [field("address1"), field("address2")].filter(Boolean).join(" ");
  const region = [field("state"), field("postalCode")].filter(Boolean).join(" ");
  return {
    firstName: field("firstName"),
    lastName: field("lastName"),
    phone: field("phone"),
    formatted: [street, field("city"), region].filter(Boolean).join(", ") || null,
  };
}

export function squarespaceOrder(
  input: unknown,
  calendar: Intl.DateTimeFormat,
): { order: IncomingOrder; externalId: string; warnings: string[] } | null {
  const raw = object(input, "order");
  if (raw.testmode === true) return null;
  if (raw.testmode !== undefined && raw.testmode !== false) throw new OrderInputError("testmode");
  const externalId = text(raw.id, "id");
  if (!externalId.trim()) throw new OrderInputError("id");
  const orderNumber = Number.isSafeInteger(raw.orderNumber)
    ? String(raw.orderNumber)
    : text(raw.orderNumber, "orderNumber");
  const createdOn = text(raw.createdOn, "createdOn");
  if (!validOrderTime(createdOn)) throw new OrderInputError("createdOn");
  const form = fields(raw.formSubmission, "formSubmission");
  const deliveryDayNextWeek = form("Delivery Day Next Week");
  const purchased = purchaseDate(createdOn, calendar);
  const healthyMealsDeliveryDate = nextWeek(purchased, deliveryDayNextWeek);
  const billing = address(raw.billingAddress, "billingAddress");
  const shipping = address(raw.shippingAddress, "shippingAddress");
  const contact: { name?: string; phone?: string } = {};
  const warnings: string[] = [];
  const lines = array(raw.lineItems, "lineItems").map((item, i) => {
    const path = `lineItems[${i}]`;
    const line = object(item, path);
    const custom = fields(line.customizations, `${path}.customizations`);
    const tasting = tastingDate(custom("送餐日期 Meal Delivery Date"), purchased);
    if (tasting.warning) warnings.push(`${path}.freeTastingDeliveryDate: ${tasting.warning}`);
    const recurringCustomerName = custom("姓名 Name");
    if (recurringCustomerName) contact.name ??= recurringCustomerName;
    const phone = custom("电话 Phone");
    if (phone) contact.phone ??= phone;
    return {
      sku: text(line.sku, `${path}.sku`),
      productName: text(line.productName, `${path}.productName`),
      quantity: quantity(line.quantity, `${path}.quantity`),
      freeTastingDeliveryDate: tasting.date,
      deliveryDayNextWeek,
      healthyMealsDeliveryDate,
      recurringDeliveryAddress: custom("地址 Address"),
      recurringCustomerName,
      healthyMealsNote:
        [custom("其他备注 Additional Notes"), form("Note")].filter(Boolean).join(" ") || null,
      freeTastingDueDate: null,
    };
  });
  const names = contact.name?.trim().split(/\s+/);
  return {
    externalId,
    warnings,
    order: {
      orderNumber,
      createdOn,
      customerEmail: optional(raw.customerEmail, "customerEmail") ?? "",
      firstName: names?.[0] || shipping.firstName || billing.firstName || "",
      lastName: names ? names.slice(1).join(" ") : shipping.lastName || billing.lastName || "",
      phone: contact.phone || shipping.phone || billing.phone || "",
      billingAddress: billing.formatted ?? "",
      shippingAddress: shipping.formatted,
      lines,
    },
  };
}
