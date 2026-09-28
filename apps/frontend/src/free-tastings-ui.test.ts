import type { FreeTastingRow } from "@lodya/core";
import { describe, expect, it } from "vitest";

import {
  INITIAL_FREE_TASTINGS_STATE,
  reduceFreeTastings,
  renderFreeTastings,
} from "./free-tastings-ui.js";

const row: FreeTastingRow = {
  firstName: "First <Name>",
  lastName: "Last",
  recurringDeliveryAddress: null,
  phone: "555-0100",
  orderNumber: "100",
  freeTastingDeliveryDate: "2026-01-03",
  lineItemQuantity: 2,
  lineItemProductName: "Tasting & Meal",
  freeTastingDueDate: "Due",
};

describe("Free Tastings UI", () => {
  it("renders all nine Workbook columns in a read-only semantic table", () => {
    const state = reduceFreeTastings(INITIAL_FREE_TASTINGS_STATE, {
      type: "loaded",
      rows: [row],
    });
    const html = renderFreeTastings(state);
    expect(html).toContain(
      "<caption>Free Tasting Order Lines for the current planning range</caption>",
    );
    for (const heading of [
      "firstName",
      "lastName",
      "sub" + "scriptionDeliveryAddress",
      "phone",
      "orderNumber",
      "freeTastingDeliveryDate",
      "lineItemQuantity",
      "lineItemProductName",
      "freeTasingDueDate",
    ])
      expect(html).toContain(`<th scope="col">${heading}</th>`);
    expect(html).toContain("First &lt;Name&gt;");
    expect(html).toContain("Tasting &amp; Meal");
    expect(html).not.toContain("<form");
    expect(html).not.toContain("<button");
  });

  it("renders an Empty State plus loading and failure states", () => {
    expect(
      renderFreeTastings(
        reduceFreeTastings(INITIAL_FREE_TASTINGS_STATE, { type: "loaded", rows: [] }),
      ),
    ).toContain('role="status" data-empty-state');
    expect(renderFreeTastings(INITIAL_FREE_TASTINGS_STATE)).toContain("Loading Free Tastings");
    expect(
      renderFreeTastings(reduceFreeTastings(INITIAL_FREE_TASTINGS_STATE, { type: "failed" })),
    ).toContain('role="alert"');
  });
});
