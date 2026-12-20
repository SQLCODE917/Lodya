import { expect, it, vi } from "vitest";
import { appendOrder, type IncomingOrder } from "./order-intake.js";

const line = {
  sku: "S",
  productName: "Lunch",
  quantity: 1,
  freeTastingDeliveryDate: null,
  deliveryDayNextWeek: null,
  healthyMealsDeliveryDate: null,
  recurringDeliveryAddress: null,
  recurringCustomerName: null,
  healthyMealsNote: null,
  freeTastingDueDate: null,
};
const order: IncomingOrder = {
  orderNumber: "20",
  customerEmail: "",
  firstName: "A",
  lastName: "",
  phone: "",
  billingAddress: "",
  shippingAddress: null,
  createdOn: "2026-01-01T00:00:00Z",
  lines: [line],
};
const manual = { kind: "manual" } as const;

it("submits one complete purchase and separates manual and store order numbers", () => {
  const append = vi.fn().mockReturnValueOnce("added").mockReturnValueOnce("existing");
  expect(appendOrder(order, manual, { append })).toEqual({ outcome: "added" });
  expect(append).toHaveBeenCalledWith({ ...order, orderNumber: "manual:20" }, manual);
  const store = { kind: "squarespace", externalId: "id", responseId: 1 } as const;
  expect(appendOrder(order, store, { append })).toEqual({ outcome: "existing" });
  expect(append).toHaveBeenLastCalledWith(order, store);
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
  expect(appendOrder({ ...order, ...changes }, manual, { append })).toEqual({
    outcome: "invalid",
    field,
  });
  expect(append).not.toHaveBeenCalled();
});
