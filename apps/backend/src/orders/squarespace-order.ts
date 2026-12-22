import { validOrderTime, type IncomingOrder } from "@lodya/core";
import { array, object, optional, OrderInputError, quantity, text } from "./input.js";
import { purchaseDate, tastingDate, nextWeek } from "./delivery-dates.js";

function fields(input: unknown, path: string) {
  const entries = array(input ?? [], path).map((item) => object(item, path));
  return {
    first(label: string) {
      return optional(entries.find((item) => item.label === label)?.value, path) || null;
    },
    values(...labels: string[]) {
      const answers = new Set<string>();
      for (const entry of entries) {
        if (typeof entry.label !== "string" || !labels.includes(entry.label)) continue;
        const answer = optional(entry.value, path)?.trim();
        if (answer) answers.add(answer);
      }
      return [...answers];
    },
  };
}

function lineRecipient(custom: ReturnType<typeof fields>, path: string, warnings: string[]) {
  function read(field: string, ...labels: string[]) {
    const values = custom.values(...labels);
    if (values.length <= 1) return values[0] ?? null;
    warnings.push(`${path}.recipient.${field}: conflicting answers`);
    return null;
  }
  const name = read("name", "姓名 Name");
  const phone = read("phone", "电话 Phone");
  const address = read("address", "地址 Address");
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
): { order: IncomingOrder; warnings: string[] } | null {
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
  const deliveryDayNextWeek = form.first("Delivery Day Next Week");
  const purchased = purchaseDate(createdOn, calendar);
  const healthyMealsDeliveryDate = nextWeek(purchased, deliveryDayNextWeek);
  const billing = address(raw.billingAddress, "billingAddress");
  const shipping =
    raw.shippingAddress == null ? null : address(raw.shippingAddress, "shippingAddress");
  const warnings: string[] = [];
  const lines = array(raw.lineItems, "lineItems").map((item, i) => {
    const path = `lineItems[${i}]`;
    const line = object(item, path);
    const custom = fields(line.customizations, `${path}.customizations`);
    const tasting = tastingDate(custom.first("送餐日期 Meal Delivery Date"), purchased);
    if (tasting.warning) warnings.push(`${path}.freeTastingDeliveryDate: ${tasting.warning}`);
    return {
      provider: {
        lineId: text(line.id, `${path}.id`),
        productId: text(line.productId, `${path}.productId`),
        variantId: text(line.variantId, `${path}.variantId`),
      },
      recipient: lineRecipient(custom, path, warnings),
      sku: text(line.sku, `${path}.sku`),
      productName: text(line.productName, `${path}.productName`),
      quantity: quantity(line.quantity, `${path}.quantity`),
      freeTastingDeliveryDate: tasting.date,
      deliveryDayNextWeek,
      healthyMealsDeliveryDate,
      healthyMealsNote:
        [custom.first("其他备注 Additional Notes"), form.first("Note")].filter(Boolean).join(" ") ||
        null,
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
