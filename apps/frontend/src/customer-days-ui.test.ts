import { buildCustomerSeed, type CustomerDays, type CustomerDaysSourceRow } from "@lodya/core";
import { describe, expect, it } from "vitest";

import {
  INITIAL_CUSTOMER_DAYS_STATE,
  reduceCustomerDays,
  renderCustomerDays,
} from "./customer-days-ui.js";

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
  displayName: "Same <Customer>",
  days: days({ monday: 1, friday: 9 }),
});

describe("Customer Meal Plan Days UI", () => {
  it("renders duplicate names and all ordered Planning Days in one semantic form table", () => {
    const customers = buildCustomerSeed([row(2), row(3)]);
    const html = renderCustomerDays({ customers, phase: "ready", message: null });
    expect(html).toContain("<form");
    expect(html).toContain("<caption>Customer Meal Plan Days</caption>");
    expect(html).toContain("Next Monday");
    expect(html.match(/data-customer-name=/g)).toHaveLength(2);
    expect(html).toContain('type="number" min="1" step="1"');
    expect(html).toContain('value=""');
  });

  it("captures skipped and nonsequential edits and emits one complete Customer", () => {
    const customer = buildCustomerSeed([row(2)])[0];
    if (customer === undefined) throw new Error("Expected a Customer fixture.");
    let transition = reduceCustomerDays(INITIAL_CUSTOMER_DAYS_STATE, {
      type: "loaded",
      customers: [customer],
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
          days: expect.objectContaining({ monday: null, tuesday: 14, friday: 9 }),
        }),
      },
    ]);
  });

  it("renders load failures and all save outcomes", () => {
    const customer = buildCustomerSeed([row(2)])[0];
    if (customer === undefined) throw new Error("Expected a Customer fixture.");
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
      reduceCustomerDays(ready, { type: "saveCompleted", result: { outcome: "updated", customer } })
        .state.message,
    ).toContain("saved");
    expect(renderCustomerDays(INITIAL_CUSTOMER_DAYS_STATE)).toContain("Loading");
    expect(renderCustomerDays(reduceCustomerDays(ready, { type: "failed" }).state)).toContain(
      'role="alert"',
    );
  });
});
