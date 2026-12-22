import { describe, expect, it } from "vitest";

import {
  ORDER_LEDGER_CONTRACT,
  OrderSeedValidationError,
  buildOrderSeed,
  isOrder,
  isOrderLine,
  listOrderLedger,
  FIRST_ORDERS,
} from "./order-ledger.js";

import type { OrderSourceRow } from "./order.js";
import { workbookOrder } from "./order-review.js";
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

  it("keeps Workbook rows in source order even when presented out of order", () => {
    const orders = buildOrderSeed([row(5), row(3, { orderNumber: "later" }), row(2)]);
    expect(orders.map((o) => o.firstSourceRow)).toEqual([2, 3]);
    expect(orders[0]?.lines.map((l) => l.sourceRow)).toEqual([2, 5]);
    expect(orders[0]).not.toHaveProperty("names");
  });
});

describe("Order Ledger contract", () => {
  const orders = buildOrderSeed([row(2)]).map(workbookOrder);
  const page = { orders, page: 0, total: 1 };
  it("normalizes the search and preserves page and selected line", () => {
    const query = { search: "  Éva   刘  ", page: 1, selected: 42 };
    const request = ORDER_LEDGER_CONTRACT.encodeRequest(query);
    expect(ORDER_LEDGER_CONTRACT.parseRequest(request)).toEqual({ ok: true, value: query });
    expect(
      listOrderLedger(
        {
          page: (input) => {
            expect(input).toEqual({ ...query, search: "éva 刘" });
            return page;
          },
        },
        query,
      ),
    ).toBe(page);
    expect(ORDER_LEDGER_CONTRACT.parseRequest({ ...request, headers: {} })).toEqual({
      ok: true,
      value: FIRST_ORDERS,
    });
  });
  it("round trips a whole ledger page", () => {
    expect(
      ORDER_LEDGER_CONTRACT.parseRequest(ORDER_LEDGER_CONTRACT.encodeRequest(undefined)),
    ).toEqual({
      ok: true,
      value: FIRST_ORDERS,
    });
    expect(ORDER_LEDGER_CONTRACT.parseResponse(ORDER_LEDGER_CONTRACT.encodeResponse(page))).toEqual(
      { ok: true, value: page },
    );
    expect(isOrder(orders[0])).toBe(true);
    expect(isOrderLine(orders[0]?.lines[0])).toBe(true);
  });

  it("rejects malformed requests and responses", () => {
    const request = ORDER_LEDGER_CONTRACT.encodeRequest(undefined);
    for (const invalid of [
      { ...request, path: "/wrong" },
      { ...request, method: "POST" },
      { ...request, body: "x" },
    ])
      expect(ORDER_LEDGER_CONTRACT.parseRequest(invalid)).toMatchObject({ ok: false });
    for (const value of [
      "%",
      ...[
        { ...FIRST_ORDERS, page: -1 },
        { ...FIRST_ORDERS, search: 9 },
        { ...FIRST_ORDERS, selected: 1 },
        { ...FIRST_ORDERS, extra: true },
      ].map((v) => encodeURIComponent(JSON.stringify(v))),
    ])
      expect(
        ORDER_LEDGER_CONTRACT.parseRequest({ ...request, headers: { "x-lodya-orders": value } }),
      ).toMatchObject({ ok: false, diagnostic: { code: "INVALID_REQUEST" } });
    const response = ORDER_LEDGER_CONTRACT.encodeResponse(page);
    for (const change of [
      { page: 1 },
      { total: 2 },
      { total: -1 },
      { page: 1.5 },
      { orders: [{}] },
      { extra: true },
      { total: 51, orders: Array(51).fill(orders[0]) },
    ])
      expect(
        ORDER_LEDGER_CONTRACT.parseResponse({
          ...response,
          body: JSON.stringify({ ...page, ...change }),
        }),
      ).toMatchObject({ ok: false, diagnostic: { code: "INVALID_RESPONSE" } });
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
