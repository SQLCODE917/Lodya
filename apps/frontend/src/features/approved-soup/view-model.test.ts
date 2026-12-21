import { expect, it } from "vitest";
import { projectApprovedSoup } from "./view-model.js";

it("labels each placement with exact Customer identity and displays prep in portions", () => {
  const soup = {
    recipeKey: "recipe:2",
    recipeName: "Synthetic Soup",
    unit: "portion",
  } as const;
  const placement = {
    ...soup,
    date: "2027-01-08",
    recipient: "Synthetic Recipient",
    slot: "Soup",
    scheduleRevision: 1,
    mealPlanDay: 1,
    week: 1,
  } as const;
  const approved = {
    placements: [
      { ...placement, customerId: "customer:2", orderLineId: 2, portions: 2 },
      { ...placement, customerId: "customer:3", orderLineId: 3, portions: 3, week: 2 as const },
    ],
    prep: [{ ...soup, portions: 5 }],
  };
  expect(projectApprovedSoup(approved, "placements").rows).toEqual([
    ["Synthetic Recipient (customer:2)", "1", "Soup", "Synthetic Soup"],
    ["Synthetic Recipient (customer:3)", "1", "Soup", "Synthetic Soup"],
  ]);
  expect(projectApprovedSoup(approved, "prep").rows).toEqual([
    ["Synthetic Soup (recipe:2)", "5", "portions"],
  ]);
});
