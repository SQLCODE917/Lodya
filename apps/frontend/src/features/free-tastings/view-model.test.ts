import type { FreeTastingRow } from "@lodya/core";
import { describe, expect, it } from "vitest";

import { projectFreeTastings } from "./view-model.js";

const ROW: FreeTastingRow = {
  sourceRow: 2,
  contactRole: "recorded",
  reviewFields: [],
  destination: { source: "missing", address: null },
  firstName: "First",
  lastName: "Last",
  recurringDeliveryAddress: null,
  phone: "555-0100",
  orderNumber: "100",
  freeTastingDeliveryDate: "2026-01-03",
  lineItemQuantity: 2,
  lineItemProductName: "Tasting",
  freeTastingDueDate: null,
};

describe("Free Tastings View Model", () => {
  it("projects optional and numeric values into display strings", () => {
    expect(projectFreeTastings({ phase: "ready", rows: [ROW] })).toEqual({
      phase: "ready",
      rows: [
        expect.objectContaining({
          recurringDeliveryAddress: "",
          freeTastingDueDate: "",
          lineItemQuantity: "2",
        }),
      ],
    });
  });
});
