import { describe, expect, it } from "vitest";
import type { Customer } from "@lodya/core";
import { changeCustomerCell } from "./controller.js";
const customer: Customer = {
  customerId: "customer",
  firstSourceRow: 2,
  displayName: "Name",
  days: {
    monday: 1,
    tuesday: null,
    wednesday: null,
    thursday: null,
    friday: 9,
    saturday: null,
    sunday: null,
    nextMonday: null,
  },
};
describe("Customer cell actions", () => {
  it("changes a name without changing identity", () => {
    expect(changeCustomerCell(customer, "displayName", "New")).toEqual({
      ...customer,
      displayName: "New",
    });
  });
  it("preserves skipped and nonsequential days", () => {
    const skipped = changeCustomerCell(customer, "monday", "");
    const changed = changeCustomerCell(skipped, "tuesday", "14");
    expect(changed.days).toMatchObject({ monday: null, tuesday: 14, friday: 9 });
  });
  it("does not save unchanged and unknown fields", () => {
    expect(changeCustomerCell(customer, "displayName", "Name")).toBe(customer);
    expect(changeCustomerCell(customer, "monday", "1")).toBe(customer);
    expect(changeCustomerCell(customer, "unknown", "1")).toBe(customer);
  });
});
