import {
  resolveDelivery,
  resolveDestination,
  validOrderTime,
  type StorePurchase,
} from "@lodya/core";
import { array, object, optional, OrderInputError, quantity, text } from "./input.js";
import { purchaseDate, tastingDate, nextWeek } from "./delivery-dates.js";

function fields(input: unknown, path: string, source: "line" | "checkout") {
  const entries = array(input ?? [], path).map((item) => object(item, path));
  return (...labels: string[]) =>
    entries.flatMap(({ label, value }) => {
      if (typeof label !== "string" || !labels.includes(label)) return [];
      const text = optional(value, path)?.trim();
      return text ? [{ source, label, text }] : [];
    });
}

function weekdays(answers: ReturnType<typeof fields>, purchased: string) {
  return answers("Delivery Day Next Week").map((answer) => ({
    ...answer,
    date: nextWeek(purchased, answer.text),
  }));
}

function lineRecipient(
  custom: ReturnType<typeof fields>,
  path: string,
  warnings: string[],
  destination: ReturnType<typeof resolveDestination>,
) {
  function read(field: string, ...labels: string[]) {
    const values = [...new Set(custom(...labels).map((a) => a.text))];
    if (values.length <= 1) return values[0] ?? null;
    warnings.push(`${path}.recipient.${field}: conflicting answers`);
    return null;
  }
  const name = read("name", "姓名 Name");
  const phone = read("phone", "电话 Phone");
  if (destination.source === "review")
    warnings.push(`${path}.recipient.address: conflicting answers`);
  const address = destination.source === "line" ? destination.address : null;
  const email = read("email", "电子邮箱 Email", "电子邮件 Email");
  return name || phone || address || email ? { name, phone, address, email } : null;
}

function address(input: unknown, path: string) {
  const value = object(input ?? {}, path);
  const field = (key: string) => optional(value[key], `${path}.${key}`)?.trim() || null;
  const street = [field("address1"), field("address2")].filter(Boolean).join(" ");
  const region = [field("state"), field("postalCode")].filter(Boolean).join(" ");
  return {
    firstName: field("firstName"),
    lastName: field("lastName"),
    phone: field("phone"),
    address: [street, field("city"), region].filter(Boolean).join(", ") || null,
  };
}

export function squarespaceOrder(
  input: unknown,
  calendar: Intl.DateTimeFormat,
  responseId: number,
  resultPosition: number,
): { order: StorePurchase; warnings: string[] } | null {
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
  const form = fields(raw.formSubmission, "formSubmission", "checkout");
  const purchased = purchaseDate(createdOn, calendar);
  const checkoutDays = weekdays(form, purchased);
  const notes = form("Note");
  const billing = address(raw.billingAddress, "billingAddress");
  const shipping =
    raw.shippingAddress == null ? null : address(raw.shippingAddress, "shippingAddress");
  const warnings: string[] = [];
  const lines = array(raw.lineItems, "lineItems").map((item, i) => {
    const path = `lineItems[${i}]`;
    const line = object(item, path);
    const custom = fields(line.customizations, `${path}.customizations`, "line");
    const destination = resolveDestination(
      custom("地址 Address").map((a) => a.text),
      shipping?.address ?? null,
    );
    const tastings = custom("送餐日期 Meal Delivery Date", "送餐时期 Meal Delivery Date").map(
      (answer) => ({
        ...answer,
        ...tastingDate(answer.text, purchased),
      }),
    );
    const result = resolveDelivery({
      weekdays: [...weekdays(custom, purchased), ...checkoutDays],
      tastings,
      notes: [...custom("其他备注 Additional Notes", "Note"), ...notes],
    });
    const correction = tastings.find((t) => t.warning)?.warning;
    if (correction) warnings.push(`${path}.freeTastingDeliveryDate: ${correction}`);
    if (result.delivery.weekday === "review")
      warnings.push(`${path}.deliveryDayNextWeek: conflicting answers`);
    if (result.delivery.tasting === "review")
      warnings.push(`${path}.freeTastingDeliveryDate: conflicting answers`);
    return {
      provider: {
        lineId: text(line.id, `${path}.id`),
        productId: text(line.productId, `${path}.productId`),
        variantId: text(line.variantId, `${path}.variantId`),
      },
      recipient: lineRecipient(custom, path, warnings, destination),
      destination,
      sku: text(line.sku, `${path}.sku`),
      productName: text(line.productName, `${path}.productName`),
      quantity: quantity(line.quantity, `${path}.quantity`),
      ...result,
      freeTastingDueDate: null,
    };
  });
  return {
    warnings,
    order: {
      origin: {
        kind: "squarespace",
        externalId,
        responseId,
        resultPosition,
        customerId: optional(raw.customerId, "customerId")?.trim() || null,
        paymentState: text(raw.paymentState, "paymentState"),
        fulfillmentStatus: text(raw.fulfillmentStatus, "fulfillmentStatus"),
      },
      orderNumber,
      createdOn,
      purchaser: {
        ...billing,
        email: optional(raw.customerEmail, "customerEmail")?.trim() || null,
      },
      shipping,
      lines,
    },
  };
}
