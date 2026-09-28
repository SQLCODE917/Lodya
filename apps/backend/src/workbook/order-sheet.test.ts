import { describe, expect, it } from "vitest";

import { mapOrderSheet, ORDER_HEADERS, WorkbookOrderSheetError } from "./order-sheet.js";

function sourceRow(): unknown[] {
  return [
    1001,
    "customer@example.test",
    "Test",
    "Customer",
    "Billing",
    null,
    "555",
    2,
    "Meal",
    "SKU",
    new Date("2026-01-02T00:00:00.000Z"),
    "Monday",
    new Date("2026-01-03T00:00:00.000Z"),
    new Date("2026-01-01T12:00:00.000Z"),
    "Delivery",
    "Recipient",
    "Note",
    "1/2/2026",
  ];
}

describe("mapOrderSheet", () => {
  it("maps all A through R values with exact date semantics", () => {
    expect(mapOrderSheet([[...ORDER_HEADERS], sourceRow()])).toEqual([
      {
        sourceRow: 2,
        orderNumber: "1001",
        customerEmail: "customer@example.test",
        firstName: "Test",
        lastName: "Customer",
        billingAddress: "Billing",
        shippingAddress: null,
        phone: "555",
        lineItemQuantity: 2,
        lineItemProductName: "Meal",
        lineItemSku: "SKU",
        freeTastingDeliveryDate: "2026-01-02",
        deliveryDayNextWeek: "Monday",
        healthyMealsDeliveryDate: "2026-01-03",
        createdOn: "2026-01-01T12:00:00.000Z",
        recurringDeliveryAddress: "Delivery",
        recurringCustomerName: "Recipient",
        healthyMealsNote: "Note",
        freeTastingDueDate: "1/2/2026",
      },
    ]);
  });

  it.each([
    [[], "A1"],
    [[["wrong"]], "A1"],
    [[[...ORDER_HEADERS], ["bad"]], "A2"],
    [[[...ORDER_HEADERS], [1001]], "H2"],
    [[[...ORDER_HEADERS], sourceRow().map((value, index) => (index === 1 ? 3 : value))], "B2"],
    [[[...ORDER_HEADERS], sourceRow().map((value, index) => (index === 13 ? "bad" : value))], "N2"],
  ] as const)("rejects malformed Orders at the exact cell %#", (rows, cell) => {
    try {
      mapOrderSheet(rows);
      expect.unreachable("Expected Orders mapping to fail.");
    } catch (error) {
      expect(error).toBeInstanceOf(WorkbookOrderSheetError);
      expect((error as WorkbookOrderSheetError).cell).toBe(cell);
    }
  });
});
