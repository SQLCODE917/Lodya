import type { ProductionListSnapshot } from "@lodya/core";
import { describe, expect, it } from "vitest";

import { INITIAL_PRODUCTION_LIST_STATE, reduceProductionList } from "./controller.js";

const SNAPSHOT: ProductionListSnapshot = {
  lists: {
    monday: [],
    tuesday: [],
    wednesday: [],
    thursday: [],
    friday: [],
    saturday: [],
    sunday: [],
    nextMonday: [],
  },
  warnings: [],
};

describe("Production List controller", () => {
  it("records loads, day selection, and failures", () => {
    const loaded = reduceProductionList(INITIAL_PRODUCTION_LIST_STATE, {
      type: "loaded",
      snapshot: SNAPSHOT,
    });
    expect(loaded.phase).toBe("ready");
    expect(reduceProductionList(loaded, { type: "daySelected", day: "sunday" }).selectedDay).toBe(
      "sunday",
    );
    expect(reduceProductionList(loaded, { type: "failed" }).phase).toBe("failed");
  });
});
