import { expect, it, vi } from "vitest";
import { appendOrder, type IncomingOrder } from "./order-intake.js";

const line = {
  sku: "S",
  productName: "Lunch",
  quantity: 1,
  freeTastingDeliveryDate: null,
  deliveryDayNextWeek: null,
  healthyMealsDeliveryDate: null,
  provider: null,
  delivery: null,
  destination: { source: "missing", address: null } as const,
  recipient: null,
  healthyMealsNote: null,
  freeTastingDueDate: null,
};
const purchaser = { firstName: "A", lastName: null, email: null, phone: "111", address: null };
const order: IncomingOrder = {
  origin: { kind: "manual" },
  orderNumber: "20",
  purchaser,
  shipping: null,
  createdOn: "2026-01-01T00:00:00Z",
  lines: [line],
};
const first = {
  ...line,
  delivery: {
    weekday: "missing",
    tasting: "missing",
    weekdays: [],
    tastings: [],
    notes: [],
  } as const,
  destination: { source: "line", address: "Office" } as const,
  provider: { lineId: "a", productId: "food", variantId: "bowl" },
  recipient: { name: "Nova Fern", email: null, phone: null, address: "Office" },
};
const second = {
  ...first,
  provider: { ...first.provider, lineId: "b" },
  recipient: { ...first.recipient, name: "Vale Birch", phone: "222" },
};
const gift: IncomingOrder = {
  ...order,
  origin: {
    kind: "squarespace",
    externalId: "id",
    responseId: 1,
    resultPosition: 0,
    customerId: "account",
    paymentState: "PAID",
    fulfillmentStatus: "PENDING",
  },
  shipping: { firstName: "Glen", lastName: "Bay", phone: "333", address: null },
  lines: [first, second],
};

it("submits each purchase once with its own summary and separate receipt identity", () => {
  const append = vi.fn().mockReturnValueOnce("added").mockReturnValueOnce("existing");
  const receipt = {
    ...order,
    lines: [{ ...line, destination: first.destination, recipient: first.recipient }],
  };
  expect(appendOrder(receipt, { append })).toEqual({ outcome: "added" });
  expect(append).toHaveBeenCalledWith({
    ...receipt,
    orderNumber: "manual:20",
    summary: { firstName: "A", lastName: "", phone: "111" },
  });
  expect(appendOrder(gift, { append })).toEqual({ outcome: "existing" });
  expect(append).toHaveBeenLastCalledWith({
    ...gift,
    summary: { firstName: "Nova", lastName: "Fern", phone: "" },
  });
  expect(append).toHaveBeenCalledTimes(2);
});

it("keeps the phone with its named contact even for a single name or an unnamed line", () => {
  const append = vi.fn().mockReturnValue("added");
  const unnamed = { ...second, recipient: { ...second.recipient, name: null } };
  const named = { ...first, recipient: { ...first.recipient, name: "包子" } };
  appendOrder({ ...gift, lines: [unnamed, named] }, { append });
  expect(append).toHaveBeenLastCalledWith(
    expect.objectContaining({ summary: { firstName: "包子", lastName: "", phone: "" } }),
  );
  appendOrder(
    {
      ...gift,
      lines: [unnamed],
      shipping: { firstName: null, lastName: "Bay", phone: null, address: null },
    },
    { append },
  );
  expect(append).toHaveBeenLastCalledWith(
    expect.objectContaining({ summary: { firstName: "", lastName: "Bay", phone: "" } }),
  );
  appendOrder(
    { ...gift, lines: [unnamed], shipping: null, purchaser: { ...purchaser, firstName: null } },
    { append },
  );
  expect(append).toHaveBeenLastCalledWith(
    expect.objectContaining({ summary: { firstName: "", lastName: "", phone: "" } }),
  );
});

it("rejects a repeated provider line ID before any write, but allows repeated products", () => {
  const append = vi.fn();
  expect(
    appendOrder({ ...gift, lines: [first, { ...second, provider: first.provider }] }, { append }),
  ).toEqual({ outcome: "invalid", field: "lineItems[1].id: duplicate" });
  expect(append).not.toHaveBeenCalled();
});

it.each([
  [{ orderNumber: " " }, "orderNumber"],
  [{ createdOn: "2026-02-30T00:00:00Z" }, "createdOn"],
  [{ createdOn: "2026-01-01" }, "createdOn"],
  [{ lines: [] }, "lines"],
  [{ lines: [line, { ...line, quantity: 0 }] }, "lines[1].quantity"],
  [{ lines: [{ ...line, sku: " " }] }, "lines[0].sku"],
  [{ lines: [{ ...line, productName: "" }] }, "lines[0].productName"],
  [
    { lines: [{ ...line, healthyMealsDeliveryDate: "2026-02-30" }] },
    "lines[0].healthyMealsDeliveryDate",
  ],
  [{ lines: [{ ...line, freeTastingDeliveryDate: "x" }] }, "lines[0].freeTastingDeliveryDate"],
] as const)("rejects an invalid purchase before writing %#", (changes, field) => {
  const append = vi.fn();
  expect(appendOrder({ ...order, ...changes }, { append })).toEqual({
    outcome: "invalid",
    field,
  });
  expect(append).not.toHaveBeenCalled();
});
