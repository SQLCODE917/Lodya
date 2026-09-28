import { buildCustomerSeed, type CustomerDays, type CustomerDaysSourceRow } from "@lodya/core";
import { describe, expect, it } from "vitest";

import { INITIAL_CUSTOMER_DAYS_STATE, reduceCustomerDays } from "./controller.js";

const days = (values: Partial<CustomerDays> = {}): CustomerDays => ({
  monday: null,
  tuesday: null,
  wednesday: null,
  thursday: null,
  friday: null,
  saturday: null,
  sunday: null,
  nextMonday: null,
  ...values,
});
const row = (sourceRow: number): CustomerDaysSourceRow => ({
  sourceRow,
  displayName: "Same Customer",
  days: days({ monday: 1, friday: 9 }),
});

function fixture() {
  const customer = buildCustomerSeed([row(2)])[0];
  if (customer === undefined) throw new Error("Expected a Customer fixture.");
  return customer;
}

describe("Customer Meal Plan Days controller", () => {
  it("owns name, skipped-day, and nonsequential edits before one save Effect", () => {
    const customer = fixture();
    let transition = reduceCustomerDays(INITIAL_CUSTOMER_DAYS_STATE, {
      type: "loaded",
      customers: [customer],
    });
    transition = reduceCustomerDays(transition.state, {
      type: "nameChanged",
      customerId: customer.customerId,
      value: "New Name",
    });
    transition = reduceCustomerDays(transition.state, {
      type: "dayChanged",
      customerId: customer.customerId,
      day: "monday",
      value: "",
    });
    transition = reduceCustomerDays(transition.state, {
      type: "dayChanged",
      customerId: customer.customerId,
      day: "tuesday",
      value: "14",
    });
    transition = reduceCustomerDays(transition.state, {
      type: "saveRequested",
      customerId: customer.customerId,
    });
    expect(transition.effects).toEqual([
      {
        type: "save",
        customer: expect.objectContaining({
          displayName: "New Name",
          days: expect.objectContaining({ monday: null, tuesday: 14, friday: 9 }),
        }),
      },
    ]);
    expect(transition.state.phase).toBe("saving");
  });

  it("records invalid, missing, saved, and failed outcomes", () => {
    const customer = fixture();
    const ready = reduceCustomerDays(INITIAL_CUSTOMER_DAYS_STATE, {
      type: "loaded",
      customers: [customer],
    }).state;
    expect(
      reduceCustomerDays(ready, {
        type: "saveCompleted",
        result: {
          outcome: "invalid",
          diagnostics: [{ code: "CUSTOMER_INVALID", field: "monday", message: "Bad day." }],
        },
      }).state.message,
    ).toBe("Bad day.");
    expect(
      reduceCustomerDays(ready, {
        type: "saveCompleted",
        result: { outcome: "not_found", customerId: customer.customerId },
      }).state.message,
    ).toContain("no longer exists");
    expect(
      reduceCustomerDays(ready, {
        type: "saveCompleted",
        result: { outcome: "updated", customer },
      }).state.message,
    ).toContain("saved");
    expect(reduceCustomerDays(ready, { type: "failed" }).state.phase).toBe("failed");
    expect(reduceCustomerDays(ready, { type: "saveRequested", customerId: "missing" })).toEqual({
      state: ready,
      effects: [],
    });
  });
});
