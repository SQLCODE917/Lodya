function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function distinctNames(values: readonly unknown[]) {
  const names = new Map<string, string>();
  for (const value of values) {
    if (typeof value !== "string") continue;
    const name = value.trim().replace(/\s+/g, " ");
    const key = name.toLowerCase();
    if (name && !names.has(key)) names.set(key, name);
  }
  return [...names.values()];
}

// Only person names can become recipients. Never offer product names or unrelated free text.
function collect(value: unknown, result: unknown[]) {
  if (Array.isArray(value)) {
    for (const item of value) collect(item, result);
  } else if (record(value)) {
    const parts = [value.firstName, value.middleName, value.lastName].filter(
      (part) => typeof part === "string",
    );
    if (parts.length) result.push(parts.join(" "));
    for (const key of ["billingAddress", "shippingAddress", "customer", "recipient", "contact"]) {
      const contact = value[key];
      if (record(contact)) result.push(contact.name);
    }
    for (const key of [
      "customerName",
      "recipientName",
      "fullName",
      "billingName",
      "shippingName",
      "contactName",
    ])
      result.push(value[key]);
    if (typeof value.label === "string" && /\bname\b|姓名|名字/i.test(value.label))
      result.push(value.value);
    for (const child of Object.values(value)) if (typeof child === "object") collect(child, result);
  }
}

export function archivedRecipients(body: string) {
  let page: unknown;
  try {
    page = JSON.parse(body);
  } catch {
    return [];
  }
  if (!record(page) || !Array.isArray(page.result)) return [];
  return page.result.flatMap((order: unknown) => {
    if (
      !record(order) ||
      order.testmode ||
      typeof order.id !== "string" ||
      !order.id ||
      !order.orderNumber
    )
      return [];
    const names: unknown[] = [];
    collect(order, names);
    return [{ number: String(order.orderNumber), id: order.id, names: distinctNames(names) }];
  });
}
