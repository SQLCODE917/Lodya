import type { HealthyMealRow } from "@lodya/core";
import { describe, expect, it } from "vitest";

import { INITIAL_HEALTHY_MEALS_STATE, reduceHealthyMeals } from "./controller.js";

const ROW = { orderNumber: "100" } as HealthyMealRow;

describe("Healthy Meals controller", () => {
  it("starts empty and keeps the last successful rows if a refresh fails", () => {
    expect(INITIAL_HEALTHY_MEALS_STATE).toEqual({ phase: "loading", rows: [] });
    const ready = reduceHealthyMeals(INITIAL_HEALTHY_MEALS_STATE, { type: "loaded", rows: [ROW] });
    expect(reduceHealthyMeals(ready, { type: "failed" })).toEqual({ phase: "failed", rows: [ROW] });
  });

  it("records loaded rows and failures", () => {
    expect(
      reduceHealthyMeals(INITIAL_HEALTHY_MEALS_STATE, { type: "loaded", rows: [ROW] }),
    ).toEqual({ phase: "ready", rows: [ROW] });
    expect(reduceHealthyMeals(INITIAL_HEALTHY_MEALS_STATE, { type: "failed" }).phase).toBe(
      "failed",
    );
  });
});
