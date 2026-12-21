import { describe, expect, it } from "vitest";

import {
  PLANNING_DAYS,
  CustomerSeedValidationError,
  buildCustomerSeed,
  type CustomerDays,
  type CustomerDaysSourceRow,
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

describe("Workbook CustomerDays import", () => {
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
});
