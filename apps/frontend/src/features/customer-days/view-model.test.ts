import { buildCustomerSeed, type CustomerDays } from "@lodya/core";
import { describe, expect, it } from "vitest";

import { projectCustomerDays } from "./view-model.js";

const DAYS: CustomerDays = {
  monday: 1,
  tuesday: null,
  wednesday: null,
  thursday: null,
  friday: 9,
  saturday: null,
  sunday: null,
  nextMonday: null,
};

describe("Customer Meal Plan Days View Model", () => {
  it("projects duplicate names and all ordered Planning Days", () => {
    const customers = buildCustomerSeed([
      { sourceRow: 2, displayName: "Same Customer", days: DAYS },
      { sourceRow: 3, displayName: "Same Customer", days: DAYS },
    ]);
    const viewModel = projectCustomerDays({ customers, phase: "ready", message: null });
    expect(viewModel.rows).toHaveLength(2);
    expect(viewModel.headings).toContain("Next Monday");
    expect(viewModel.rows[0]?.days).toEqual([
      expect.objectContaining({ day: "monday", value: "1" }),
      expect.objectContaining({ day: "tuesday", value: "" }),
      expect.anything(),
      expect.anything(),
      expect.objectContaining({ day: "friday", value: "9" }),
      expect.anything(),
      expect.anything(),
      expect.objectContaining({ day: "nextMonday", value: "" }),
    ]);
  });
});
