import { it, expect } from "vitest";
import { parseHistory, initializeHistory, type HistoryPort } from "./schedule-history.js";
import { decideScheduleEntitlement, schedulePurchaseEvidence } from "./purchased-days.js";
import type { ServiceSchedule } from "./service-scheduling.js";

const monday = "2026-12-14";
const today = "2026-12-22";
const row = {
  name: "Casey",
  orderNumber: "401",
  lineId: 12,
  days: [23, null, 24, 25, 26, 27, null, null],
};
it.each([
  [{ monday: today, rows: [row] }, "Choose a Monday for the historical week."],
  [{ monday, rows: [] }, "Supply at least one row."],
  [{ monday, rows: [{ ...row, days: [1] }] }, "Row 1: supply a recipient and eight cells."],
  [
    { monday, rows: [{ ...row, manualId: "other" }] },
    "Row 1: identify one manual purchase or one Squarespace line.",
  ],
  [{ monday, rows: [row, row] }, "Row 2: repeated purchase line."],
  [
    { monday, rows: [{ ...row, days: Array(8).fill(null) }] },
    "Row 1: supply at least one delivery.",
  ],
  [
    { monday, rows: [{ ...row, days: [1, null, 1, null, null, null, null, null] }] },
    "Row 1, cell 3: Meal days must increase in date order.",
  ],
  [
    { monday, rows: [{ ...row, days: [1, null, null, null, null, null, 2, null] }] },
    "Row 1, cell 7: Choose Monday through Saturday.",
  ],
  [
    { monday, rows: [{ ...row, days: ["23", null, null, null, null, null, null, null] }] },
    "Row 1, cell 1: Enter a meal day from 1 to 40.",
  ],
] as const)("rejects invalid historical input %#", (input, message) =>
  expect(() => parseHistory(input, today)).toThrowError(new Error(message)),
);
it("protects the shared Monday and retains sparse dates exactly", () => {
  expect(() => parseHistory({ monday, rows: [row] }, "2026-12-21")).toThrowError(
    "Both Mondays must be in the past.",
  );
  const batch = parseHistory({ monday, rows: [row] }, today);
  expect(batch.rows[0]?.days.map((d) => [d.date, d.mealPlanDay])).toEqual([
    ["2026-12-14", 23],
    ["2026-12-16", 24],
    ["2026-12-17", 25],
    ["2026-12-18", 26],
    ["2026-12-19", 27],
  ]);
});
it("requires the exact purchase, recipient and eligibility before creating a schedule", () => {
  let saved: ServiceSchedule | null = null;
  const batch = parseHistory({ monday, rows: [row] }, today);
  const rules = new Map([["X", { kind: "fixed" as const, days: 20 }]]);
  const port: HistoryPort = {
    transaction: (run) => run(),
    manual: () => {
      throw Error("Unexpected manual purchase");
    },
    lookup: (id) => ({
      lineId: id,
      orderNumber: "401",
      orderName: "Casey",
      quantity: 1,
      productName: "Meals",
      sku: "X",
      schedule: saved,
      entitlement: decideScheduleEntitlement(
        schedulePurchaseEvidence("squarespace", "X", 1, rules),
      ),
    }),
    recipient: () => "Casey",
    create: (s) => {
      saved = s;
      return true;
    },
  };
  expect(() => initializeHistory(batch, port)).toThrowError(
    "Row 1: delivery exceeds the purchase limit.",
  );
  expect(() =>
    initializeHistory(parseHistory({ monday, rows: [{ ...row, name: "Other" }] }, today), port),
  ).toThrowError("Row 1: purchase or recipient mismatch.");
  expect(saved).toBeNull();
  rules.clear();
  expect(initializeHistory(batch, port)).toEqual({
    manualOrdersAdded: 0,
    schedulesAdded: 1,
    deliveriesAdded: 5,
    unchanged: 0,
  });
  expect(initializeHistory(batch, port)).toEqual({
    manualOrdersAdded: 0,
    schedulesAdded: 0,
    deliveriesAdded: 0,
    unchanged: 1,
  });
});
