import { expect, it } from "vitest";
import { projectSoupDraft, projectSoupOptions } from "./view-model.js";

it("presents the catalog identity and keeps delivery day and Menu Week separate", () => {
  expect(
    projectSoupOptions(
      [
        {
          lineId: 2,
          orderNumber: "TEST",
          sku: "SOUP",
          productName: "Synthetic",
          quantity: 1,
          entitlement: {
            evidence: { origin: "manual", quantity: 1, rule: null, purchase: { kind: "unknown" } },
            requiresAllocation: false,
            status: "confirmed",
            days: 1,
            reason: null,
          },
          orderName: "Test Buyer",
          schedule: null,
        },
      ],
      {
        recipes: [
          {
            sourceKey: "soup-2",
            firstSourceRow: 2,
            englishName: "Soup",
            chineseName: null,
            components: [],
          },
        ],
        warnings: [],
      },
    ),
  ).toEqual({
    lines: [{ value: "2", label: "TEST · SOUP · line 2" }],
    recipes: [{ value: "soup-2", label: "Soup (soup-2)" }],
  });
  expect(
    projectSoupDraft({
      date: "2027-01-08",
      customerId: "recipient",
      recipient: "Recipient",
      mealPlanDay: 1,
      week: 2,
      portions: 2,
      recipe: { key: "soup-2", name: "Soup" },
      issue: null,
    }),
  ).toMatchObject({
    cells: ["2027-01-08", "Recipient (recipient)", "Day 1", "Week 2", "Soup", "2", "Soup"],
    warning: false,
  });
  expect(
    projectSoupDraft({
      date: "2027-01-08",
      customerId: "recipient",
      recipient: "Recipient",
      mealPlanDay: 1,
      week: null,
      portions: null,
      recipe: null,
      issue: "Unclassified week",
    }),
  ).toMatchObject({
    cells: ["2027-01-08", "Recipient (recipient)", "Day 1", "", "Soup", "", "Unclassified week"],
    warning: true,
  });
});
