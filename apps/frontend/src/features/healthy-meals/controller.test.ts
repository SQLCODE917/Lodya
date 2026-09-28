import type { HealthyMealRow } from "@lodya/core";
import { describe, expect, it } from "vitest";

import {
  INITIAL_HEALTHY_MEALS_STATE,
  reduceHealthyMeals,
  startHealthyMeals,
} from "./controller.js";

const ROW = { orderNumber: "100" } as HealthyMealRow;

describe("Healthy Meals controller", () => {
  it("starts with one load Effect", () => {
    expect(startHealthyMeals()).toEqual({
      state: INITIAL_HEALTHY_MEALS_STATE,
      effects: [{ type: "load" }],
    });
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
