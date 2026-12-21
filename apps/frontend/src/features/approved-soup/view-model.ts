import type { APPROVED_SOUP_CONTRACT } from "@lodya/core";

type Snapshot = Parameters<typeof APPROVED_SOUP_CONTRACT.encodeResponse>[0];
export type ApprovedSoupMode = "placements" | "prep";

export function projectApprovedSoup(snapshot: Snapshot, mode: ApprovedSoupMode) {
  if (mode === "placements") {
    return {
      caption: "Approved Soup placements",
      headings: ["Customer", "Meal Plan Day", "Slot", "Recipe"],
      rows: snapshot.placements.map((placement) => [
        placement.recipient,
        String(placement.mealPlanDay),
        placement.slot,
        placement.recipeName,
      ]),
    };
  }
  return {
    caption: "Approved Soup prep",
    headings: ["Recipe", "Quantity", "Unit"],
    rows: snapshot.prep.map((row) => [row.recipeName, String(row.portions), "portions"]),
  };
}
