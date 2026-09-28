import type { EditableSettings } from "@lodya/core";
import { describe, expect, it } from "vitest";

import { projectEditableSettings } from "./view-model.js";

const SETTINGS: EditableSettings = {
  freeTastingSkus: ["FREE"],
  oneDayTastingSkus: ["ONE"],
  healthyMealSkus: ["HEALTHY-A", "HEALTHY-B"],
  planningDateFrom: "2026-01-01",
  planningDateTo: "2026-01-07",
};

describe("Editable Settings View Model", () => {
  it("projects every setting into display values", () => {
    expect(
      projectEditableSettings({
        stored: SETTINGS,
        draft: SETTINGS,
        phase: "ready",
        message: null,
      }),
    ).toEqual({
      phase: "ready",
      message: "",
      skuFields: [
        { label: "Free Tastings", field: "freeTastingSkus", value: "FREE" },
        { label: "1-Day Tasting", field: "oneDayTastingSkus", value: "ONE" },
        {
          label: "Healthy Meals",
          field: "healthyMealSkus",
          value: "HEALTHY-A\nHEALTHY-B",
        },
      ],
      planningDateFrom: "2026-01-01",
      planningDateTo: "2026-01-07",
    });
  });

  it("projects absent settings without invented values", () => {
    expect(
      projectEditableSettings({
        stored: null,
        draft: null,
        phase: "empty",
        message: null,
      }),
    ).toMatchObject({ skuFields: [], planningDateFrom: "", planningDateTo: "" });
  });
});
