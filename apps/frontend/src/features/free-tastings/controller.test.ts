import type { FreeTastingRow } from "@lodya/core";
import { describe, expect, it } from "vitest";

import { INITIAL_FREE_TASTINGS_STATE, reduceFreeTastings } from "./controller.js";

const ROW = { orderNumber: "100" } as FreeTastingRow;

describe("Free Tastings controller", () => {
  it("starts empty and keeps the last successful rows if a refresh fails", () => {
    expect(INITIAL_FREE_TASTINGS_STATE).toEqual({ phase: "loading", rows: [] });
    const ready = reduceFreeTastings(INITIAL_FREE_TASTINGS_STATE, { type: "loaded", rows: [ROW] });
    expect(reduceFreeTastings(ready, { type: "failed" })).toEqual({ phase: "failed", rows: [ROW] });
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
