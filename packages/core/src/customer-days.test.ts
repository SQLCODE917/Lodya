import { describe, expect, it, vi } from "vitest";

import {
  LIST_CUSTOMERS_CONTRACT,
  PLANNING_DAYS,
  UPDATE_CUSTOMER_CONTRACT,
  CustomerSeedValidationError,
  buildCustomerSeed,
  listCustomerDays,
  updateCustomerDays,
  type Customer,
  type CustomerDays,
  type CustomerDaysSourceRow,
  type CustomerDaysPort,
} from "./customer-days.js";

function days(values: Partial<CustomerDays> = {}): CustomerDays {
  return {
    monday: null,
    tuesday: null,
    wednesday: null,
    thursday: null,
    friday: null,
    saturday: null,
    sunday: null,
    nextMonday: null,
    ...values,
  };
}

function row(
  sourceRow: number,
  values: Partial<CustomerDaysSourceRow> = {},
): CustomerDaysSourceRow {
  return { sourceRow, displayName: "Kitchen Customer", days: days(), ...values };
}

describe("Customer Meal Plan Days", () => {
  it("builds source-ordered Customers while preserving skips and nonsequential values", () => {
    const customers = buildCustomerSeed([
      row(3, { displayName: "Same", days: days({ monday: 9, friday: 2 }) }),
      row(2, { displayName: "Same", days: days({ tuesday: 4 }) }),
    ]);
    expect(PLANNING_DAYS).toEqual([
      "monday",
      "tuesday",
      "wednesday",
      "thursday",
      "friday",
      "saturday",
      "sunday",
      "nextMonday",
    ]);
    expect(customers.map(({ customerId }) => customerId)).toEqual(["customer:2", "customer:3"]);
    expect(customers[1]).toMatchObject({
      displayName: "Same",
      days: { monday: 9, tuesday: null, friday: 2 },
    });
  });

  it.each([
    [[row(1)], "firstSourceRow"],
    [[row(2), row(2)], "firstSourceRow"],
    [[row(2, { displayName: " " })], "displayName"],
    [[row(2, { days: days({ monday: 0 }) })], "monday"],
    [[row(2, { days: days({ nextMonday: 1.5 }) })], "nextMonday"],
  ] as const)("rejects invalid source rows %#", (rows, field) => {
    expect(() => buildCustomerSeed(rows)).toThrowError(CustomerSeedValidationError);
    try {
      buildCustomerSeed(rows);
    } catch (error) {
      expect((error as CustomerSeedValidationError).diagnostics[0]?.field).toBe(field);
    }
  });

  it("lists in source order and replaces one complete validated Customer", async () => {
    const customers = buildCustomerSeed([row(3), row(2)]);
    const replace = vi.fn<CustomerDaysPort["replace"]>();
    const port: CustomerDaysPort = {
      list: () => [...customers].reverse(),
      find: (id) => customers.find(({ customerId }) => customerId === id) ?? null,
      replace,
    };
    await expect(listCustomerDays(port)).resolves.toEqual(customers);
    const existing = customers[0];
    if (existing === undefined) throw new Error("Expected a Customer fixture.");
    const candidate = {
      ...existing,
      displayName: " Renamed ",
      days: days({ monday: 7, thursday: 2 }),
    };
    await expect(updateCustomerDays(candidate, port)).resolves.toMatchObject({
      outcome: "updated",
      customer: { displayName: "Renamed", days: { monday: 7, tuesday: null, thursday: 2 } },
    });
    expect(replace).toHaveBeenCalledOnce();
  });

  it("returns invalid and not-found outcomes without writing", async () => {
    const existing = buildCustomerSeed([row(2)])[0];
    if (existing === undefined) throw new Error("Expected a Customer fixture.");
    const replace = vi.fn<CustomerDaysPort["replace"]>();
    const port: CustomerDaysPort = {
      list: () => [],
      find: (id) => (id === existing.customerId ? existing : null),
      replace,
    };
    await expect(
      updateCustomerDays({ ...existing, days: days({ sunday: -1 }) }, port),
    ).resolves.toMatchObject({ outcome: "invalid" });
    await expect(updateCustomerDays({ ...existing, customerId: "missing" }, port)).resolves.toEqual(
      { outcome: "not_found", customerId: "missing" },
    );
    expect(replace).not.toHaveBeenCalled();
  });
});

describe("Customer contracts", () => {
  const seeded = buildCustomerSeed([row(2)])[0];
  if (seeded === undefined) throw new Error("Expected a Customer fixture.");
  const customer: Customer = seeded;

  it("round trips list and update boundaries", () => {
    expect(LIST_CUSTOMERS_CONTRACT.parseRequest(LIST_CUSTOMERS_CONTRACT.encodeRequest())).toEqual({
      ok: true,
      value: undefined,
    });
    expect(
      LIST_CUSTOMERS_CONTRACT.parseResponse(LIST_CUSTOMERS_CONTRACT.encodeResponse([customer])),
    ).toEqual({ ok: true, value: [customer] });
    expect(
      UPDATE_CUSTOMER_CONTRACT.parseRequest(
        UPDATE_CUSTOMER_CONTRACT.encodeRequest({
          editSessionId: "test",
          sequence: 1,
          record: customer,
        }),
      ),
    ).toEqual({ ok: true, value: { editSessionId: "test", sequence: 1, record: customer } });
    const result = { outcome: "updated", customer } as const;
    expect(
      UPDATE_CUSTOMER_CONTRACT.parseResponse(
        UPDATE_CUSTOMER_CONTRACT.encodeResponse({
          outcome: "completed",
          sequence: 1,
          result: result,
        }),
      ),
    ).toEqual({ ok: true, value: { outcome: "completed", sequence: 1, result } });
  });

  it("rejects malformed requests, primitive values, extra fields, and mismatched statuses", () => {
    const listRequest = LIST_CUSTOMERS_CONTRACT.encodeRequest();
    for (const invalid of [
      { ...listRequest, path: "/wrong" },
      { ...listRequest, method: "POST" },
      { ...listRequest, body: "x" },
    ])
      expect(LIST_CUSTOMERS_CONTRACT.parseRequest(invalid)).toMatchObject({ ok: false });
    const updateRequest = UPDATE_CUSTOMER_CONTRACT.encodeRequest({
      editSessionId: "test",
      sequence: 1,
      record: customer,
    });
    for (const invalid of [
      { ...updateRequest, method: "POST" },
      { ...updateRequest, headers: {} },
      { ...updateRequest, body: "{" },
      { ...updateRequest, body: "1" },
      { ...updateRequest, body: JSON.stringify({ ...customer, extra: true }) },
    ])
      expect(UPDATE_CUSTOMER_CONTRACT.parseRequest(invalid)).toMatchObject({ ok: false });
    const response = UPDATE_CUSTOMER_CONTRACT.encodeResponse({
      outcome: "completed",
      sequence: 1,
      result: {
        outcome: "not_found",
        customerId: "missing",
      },
    });
    expect(UPDATE_CUSTOMER_CONTRACT.parseResponse({ ...response, status: 200 })).toMatchObject({
      ok: false,
    });
    expect(
      LIST_CUSTOMERS_CONTRACT.parseResponse({
        status: 200,
        headers: response.headers,
        body: "[{}]",
      }),
    ).toMatchObject({ ok: false });
  });
});
