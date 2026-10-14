import { describe, expect, it } from "vitest";
import type { Customer } from "@lodya/core";
import { createRecordEdit } from "../../shared/editing/record-state.js";
import { projectCustomerDays } from "./view-model.js";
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
describe("Customer Days projection", () => {
  it("projects editable names and eight ordered optional integer cells", () => {
    const vm = projectCustomerDays([createRecordEdit(customer)]);
    expect(vm.headings).toEqual([
      "Customer",
      "Monday",
      "Tuesday",
      "Wednesday",
      "Thursday",
      "Friday",
      "Saturday",
      "Sunday",
      "Next Monday",
    ]);
    expect(vm.rows[0]?.cells[0]).toMatchObject({
      key: "displayName",
      value: "Name",
      required: true,
    });
    expect(vm.rows[0]?.cells[1]).toMatchObject({ key: "monday", value: "1", kind: "integer" });
    expect(vm.rows[0]?.cells[2]?.value).toBe("");
  });
  it("projects empty and failed views", () => {
    expect(projectCustomerDays([], "failed")).toMatchObject({ phase: "failed", rows: [] });
  });
});
