import { expect, it } from "vitest";
import { editDelivery, serviceWeek } from "./weekly-schedule.js";
it("steps by seven local dates with a shared Monday across years and daylight changes", () => {
  expect(serviceWeek("2027-01-03")).toEqual({ from: "2026-12-28", through: "2027-01-04" });
  expect(serviceWeek("2027-03-15", -1)).toEqual({ from: "2027-03-08", through: "2027-03-15" });
  expect(serviceWeek("2027-03-08", 1).from).toBe("2027-03-15");
});
const delivery = (date: string, mealPlanDay: number | null) => ({
  date,
  mealPlanDay,
  skipped: mealPlanDay === null,
});
it("stores only the requested day and permits gaps without an inferred start", () => {
  const first = delivery("2026-12-16", 23);
  expect(editDelivery([], first.date, 23, 40)).toEqual([first]);
  expect(editDelivery([first], "2026-12-19", 27, 40)).toEqual([first, delivery("2026-12-19", 27)]);
  expect(editDelivery([first], first.date, 24, 40)).toEqual([delivery(first.date, 24)]);
  for (const day of [22, 23])
    expect(editDelivery([first], "2026-12-17", day, 40)).toEqual({
      reason: "Meal days must increase in date order.",
    });
});
it("shifts only scheduled meals, crossing Sunday, an explicit skip and a week boundary", () => {
  const days = [
    delivery("2026-12-16", 23),
    delivery("2026-12-17", 24),
    delivery("2026-12-19", 25),
    delivery("2026-12-21", null),
  ];
  expect(editDelivery(days, "2026-12-17", null, 40)).toEqual([
    days[0],
    delivery("2026-12-17", null),
    delivery("2026-12-19", 24),
    days[3],
    delivery("2026-12-22", 25),
  ]);
  expect(days[1]?.mealPlanDay).toBe(24);
  expect(editDelivery(days, "2026-12-21", 26, 40)).toEqual([
    ...days.slice(0, 3),
    delivery("2026-12-21", 26),
  ]);
});
