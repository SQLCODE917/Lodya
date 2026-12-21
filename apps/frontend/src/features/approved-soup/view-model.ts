import type { ApprovedSoupSnapshot } from "@lodya/core";
export type ApprovedSoupMode = "placements" | "prep";

export function projectApprovedSoup(snapshot: ApprovedSoupSnapshot, mode: ApprovedSoupMode) {
  if (mode === "placements") {
    return {
      caption: "Approved Soup placements",
      headings: ["Customer", "Meal Plan Day", "Slot", "Recipe"],
      rows: snapshot.placements.map((placement) => [
        `${placement.recipient} (${placement.customerId})`,
        String(placement.mealPlanDay),
        placement.slot,
        placement.recipeName,
      ]),
    };
  }
  return {
    caption: "Approved Soup prep",
    headings: ["Recipe", "Quantity", "Unit"],
    rows: snapshot.prep.map((row) => [
      `${row.recipeName} (${row.recipeKey})`,
      String(row.portions),
      "portions",
    ]),
  };
}
