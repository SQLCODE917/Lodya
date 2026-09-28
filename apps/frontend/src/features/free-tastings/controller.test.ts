import type { FreeTastingRow } from "@lodya/core";
import { describe, expect, it } from "vitest";

import {
  INITIAL_FREE_TASTINGS_STATE,
  reduceFreeTastings,
  startFreeTastings,
} from "./controller.js";

const ROW = { orderNumber: "100" } as FreeTastingRow;

describe("Free Tastings controller", () => {
  it("starts with one load Effect", () => {
    expect(startFreeTastings()).toEqual({
      state: INITIAL_FREE_TASTINGS_STATE,
      effects: [{ type: "load" }],
    });
  });

  it("records loaded rows and failures", () => {
    expect(
      reduceFreeTastings(INITIAL_FREE_TASTINGS_STATE, { type: "loaded", rows: [ROW] }),
    ).toEqual({ phase: "ready", rows: [ROW] });
    expect(reduceFreeTastings(INITIAL_FREE_TASTINGS_STATE, { type: "failed" }).phase).toBe(
      "failed",
    );
  });
});
