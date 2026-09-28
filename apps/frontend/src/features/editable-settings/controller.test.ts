import type { EditableSettings } from "@lodya/core";
import { describe, expect, it } from "vitest";

import {
  INITIAL_EDITABLE_SETTINGS_STATE,
  reduceEditableSettings,
  startEditableSettings,
} from "./controller.js";

const SETTINGS: EditableSettings = {
  freeTastingSkus: ["FREE"],
  oneDayTastingSkus: ["ONE"],
  healthyMealSkus: ["HEALTHY-A", "HEALTHY-B"],
  planningDateFrom: "2026-01-01",
  planningDateTo: "2026-01-07",
};

function readyState() {
  return reduceEditableSettings(INITIAL_EDITABLE_SETTINGS_STATE, {
    type: "loaded",
    snapshot: { state: "available", settings: SETTINGS },
  }).state;
}

describe("Editable Settings controller", () => {
  it("starts with one load Effect and owns all draft edits", () => {
    expect(startEditableSettings()).toEqual({
      state: INITIAL_EDITABLE_SETTINGS_STATE,
      effects: [{ type: "load" }],
    });
    let state = readyState();
    state = reduceEditableSettings(state, {
      type: "skuChanged",
      field: "healthyMealSkus",
      value: "NEW-A\r\nNEW-B",
    }).state;
    state = reduceEditableSettings(state, {
      type: "dateChanged",
      field: "planningDateTo",
      value: "2026-01-08",
    }).state;
    const saving = reduceEditableSettings(state, { type: "saveRequested" });
    expect(saving.effects).toEqual([
      {
        type: "save",
        settings: {
          ...SETTINGS,
          healthyMealSkus: ["NEW-A", "NEW-B"],
          planningDateTo: "2026-01-08",
        },
      },
    ]);
    expect(saving.state.phase).toBe("saving");
  });

  it("records empty, saved, validation, and network outcomes", () => {
    expect(
      reduceEditableSettings(INITIAL_EDITABLE_SETTINGS_STATE, {
        type: "loaded",
        snapshot: { state: "empty" },
      }).state.phase,
    ).toBe("empty");
    const loaded = readyState();
    expect(
      reduceEditableSettings(loaded, {
        type: "saveCompleted",
        result: { outcome: "updated", settings: SETTINGS },
      }).state.message,
    ).toBe("Editable Settings saved.");
    expect(
      reduceEditableSettings(loaded, {
        type: "saveCompleted",
        result: {
          outcome: "invalid",
          diagnostics: [
            {
              code: "DATE_RANGE_INVALID",
              field: "planningDateTo",
              index: null,
              message: "Invalid range.",
            },
          ],
        },
      }).state.message,
    ).toBe("Invalid range.");
    expect(reduceEditableSettings(loaded, { type: "saveFailed" }).state.message).toContain(
      "Unable to save",
    );
    expect(reduceEditableSettings(loaded, { type: "loadFailed" }).state.phase).toBe("failed");
  });

  it("ignores edits and saves before settings load", () => {
    for (const action of [
      { type: "skuChanged", field: "freeTastingSkus", value: "X" },
      { type: "dateChanged", field: "planningDateFrom", value: "2026-01-01" },
      { type: "saveRequested" },
    ] as const) {
      expect(reduceEditableSettings(INITIAL_EDITABLE_SETTINGS_STATE, action)).toEqual({
        state: INITIAL_EDITABLE_SETTINGS_STATE,
        effects: [],
      });
    }
  });
});
