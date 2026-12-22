import { expect, it } from "vitest";
import { resolveDelivery, resolveDestination } from "./delivery.js";

const monday = {
  source: "checkout",
  label: "weekday",
  text: "Monday",
  date: "2026-02-16",
} as const;
const thursday = {
  source: "line",
  label: "weekday",
  text: "Thursday",
  date: "2026-02-19",
} as const;
const tasting = { source: "line", label: "date", text: "02/21/2026", date: "2026-02-21" } as const;
const empty = { weekdays: [], tastings: [], notes: [] };

it("retains both sides of a weekday conflict without losing an independent tasting date", () => {
  const weekdays = [thursday, monday];
  const result = resolveDelivery({
    ...empty,
    weekdays,
    tastings: [tasting, { ...tasting, text: tasting.date }],
  });
  expect(result).toMatchObject({
    deliveryDayNextWeek: null,
    healthyMealsDeliveryDate: null,
    freeTastingDeliveryDate: tasting.date,
    delivery: { weekday: "review", tasting: "resolved", weekdays },
  });
});

it("keeps agreement, text-only choices and missing answers distinct", () => {
  const weekdays = [{ ...monday, source: "line" as const }, monday];
  expect(resolveDelivery({ ...empty, weekdays })).toMatchObject({
    deliveryDayNextWeek: "Monday",
    healthyMealsDeliveryDate: monday.date,
    delivery: { weekday: "resolved", tasting: "missing", weekdays },
  });
  expect(
    resolveDelivery({ ...empty, weekdays: [{ ...monday, text: "Thursday 7/17", date: null }] }),
  ).toMatchObject({
    deliveryDayNextWeek: "Thursday 7/17",
    healthyMealsDeliveryDate: null,
    delivery: { weekday: "resolved" },
  });
  expect(resolveDelivery(empty).delivery.weekday).toBe("missing");
});

it("never falls back to shipping when recipient addresses conflict", () => {
  expect(resolveDestination(["A", "B"], "C")).toEqual({
    source: "review",
    answers: ["A", "B"],
    address: null,
  });
  expect(resolveDestination(["A", "A"], "C")).toEqual({ source: "line", address: "A" });
  expect(resolveDestination([], "C")).toEqual({ source: "shipping", address: "C" });
  expect(resolveDestination([], null)).toEqual({ source: "missing", address: null });
});

it("keeps note evidence while showing each note once with line instructions first", () => {
  const gate = { source: "checkout", label: "note", text: "Gate" } as const;
  const ring = { source: "line", label: "other note", text: "Ring" } as const;
  const notes = [gate, ring, { ...gate, source: "line" as const }, { ...ring, text: "Wait" }];
  expect(resolveDelivery({ ...empty, notes })).toMatchObject({
    healthyMealsNote: "Ring Gate Wait",
    delivery: { notes },
  });
});
