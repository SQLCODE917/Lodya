import { describe, expect, it } from "vitest";

import {
  ORDER_LEDGER_CONTRACT,
  OrderSeedValidationError,
  buildOrderSeed,
  isOrder,
  isOrderLine,
  listOrderLedger,
  type OrderSourceRow,
} from "./order-ledger.js";

function row(sourceRow: number, values: Partial<OrderSourceRow> = {}): OrderSourceRow {
  return {
    sourceRow,
    orderNumber: "1001",
    customerEmail: "customer@example.test",
    firstName: "Test",
    lastName: "Customer",
    billingAddress: "Billing address",
    shippingAddress: null,
    phone: "555-0100",
    lineItemQuantity: 1,
    lineItemProductName: "Meal",
    lineItemSku: "MEAL",
    freeTastingDeliveryDate: null,
    deliveryDayNextWeek: "Monday",
    healthyMealsDeliveryDate: null,
    createdOn: "2026-01-01T12:00:00.000Z",
    recurringDeliveryAddress: null,
    recurringCustomerName: null,
    healthyMealsNote: null,
    freeTastingDueDate: null,
    ...values,
  };
}

describe("Order Seed", () => {
  it("groups source rows into source-ordered Orders and Order Lines", () => {
    const orders = buildOrderSeed([
      row(4, { orderNumber: "1002", lineItemSku: "B" }),
      row(2, { lineItemSku: "A" }),
      row(3, { lineItemSku: "C" }),
    ]);
    expect(orders.map(({ orderNumber }) => orderNumber)).toEqual(["1001", "1002"]);
    expect(orders[0]?.lines.map(({ sourceRow }) => sourceRow)).toEqual([2, 3]);
    expect(orders[0]).toMatchObject({ firstSourceRow: 2, shippingAddress: null });
  });

  it.each([
    [[row(1)], "SOURCE_ROW_INVALID"],
    [[row(2), row(2)], "DUPLICATE_SOURCE_ROW"],
    [[row(2, { orderNumber: " " })], "ORDER_NUMBER_REQUIRED"],
    [[row(2, { lineItemQuantity: 0 })], "ORDER_LINE_INVALID"],
    [[row(2), row(3, { firstName: "Different" })], "ORDER_SNAPSHOT_CONFLICT"],
  ] as const)("rejects invalid Order source rows %#", (rows, code) => {
    expect(() => buildOrderSeed(rows)).toThrowError(OrderSeedValidationError);
    try {
      buildOrderSeed(rows);
    } catch (error) {
      expect((error as OrderSeedValidationError).diagnostics[0]?.code).toBe(code);
    }
  });

  it("orders records returned by the Port", async () => {
    const records = buildOrderSeed([row(2), row(4, { orderNumber: "1002" })]);
    await expect(listOrderLedger({ list: () => [...records].reverse() })).resolves.toEqual(records);
  });
});

describe("Order Ledger contract", () => {
  it("round trips one complete Order Ledger", () => {
    const orders = buildOrderSeed([row(2)]);
    expect(ORDER_LEDGER_CONTRACT.parseRequest(ORDER_LEDGER_CONTRACT.encodeRequest())).toEqual({
      ok: true,
      value: undefined,
    });
    expect(
      ORDER_LEDGER_CONTRACT.parseResponse(ORDER_LEDGER_CONTRACT.encodeResponse(orders)),
    ).toEqual({ ok: true, value: orders });
    expect(isOrder(orders[0])).toBe(true);
    expect(isOrderLine(orders[0]?.lines[0])).toBe(true);
  });

  it("rejects malformed requests and responses", () => {
    const request = ORDER_LEDGER_CONTRACT.encodeRequest();
    for (const invalid of [
      { ...request, path: "/wrong" },
      { ...request, method: "POST" },
      { ...request, body: "x" },
    ])
      expect(ORDER_LEDGER_CONTRACT.parseRequest(invalid)).toMatchObject({ ok: false });
    const response = ORDER_LEDGER_CONTRACT.encodeResponse(buildOrderSeed([row(2)]));
    for (const invalid of [
      { ...response, status: 500 },
      { ...response, headers: {} },
      { ...response, body: "{" },
      { ...response, body: "[{}]" },
    ])
      expect(ORDER_LEDGER_CONTRACT.parseResponse(invalid)).toMatchObject({ ok: false });
    expect(isOrder(null)).toBe(false);
    expect(isOrderLine({})).toBe(false);
  });
});
