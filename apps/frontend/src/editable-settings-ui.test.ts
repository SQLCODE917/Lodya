import type { EditableSettings } from "@lodya/core";
import { describe, expect, it } from "vitest";

import {
  INITIAL_EDITABLE_SETTINGS_STATE,
  reduceEditableSettings,
  renderEditableSettings,
  startEditableSettings,
} from "./editable-settings-ui.js";

const SETTINGS: EditableSettings = {
  freeTastingSkus: ["FREE"],
  oneDayTastingSkus: ["ONE"],
  healthyMealSkus: ["HEALTHY-A", "HEALTHY-B"],
  planningDateFrom: "2026-01-01",
  planningDateTo: "2026-01-07",
};

describe("Editable Settings controller", () => {
  it("starts with one load effect and owns all draft edits", () => {
    expect(startEditableSettings()).toEqual({
      state: INITIAL_EDITABLE_SETTINGS_STATE,
      effects: [{ type: "load" }],
    });
    let state = reduceEditableSettings(INITIAL_EDITABLE_SETTINGS_STATE, {
      type: "loaded",
      snapshot: { state: "available", settings: SETTINGS },
    }).state;
    state = reduceEditableSettings(state, {
      type: "skuChanged",
      field: "healthyMealSkus",
      value: "NEW-A\nNEW-B",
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
  });

  it("projects saved, validation, and network outcomes", () => {
    const loaded = reduceEditableSettings(INITIAL_EDITABLE_SETTINGS_STATE, {
      type: "loaded",
      snapshot: { state: "available", settings: SETTINGS },
    }).state;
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

describe("Editable Settings view", () => {
  it("renders a semantic table, native form, textareas, and date inputs", () => {
    const state = reduceEditableSettings(INITIAL_EDITABLE_SETTINGS_STATE, {
      type: "loaded",
      snapshot: { state: "available", settings: SETTINGS },
    }).state;
    const html = renderEditableSettings(state);
    expect(html).toContain("<form data-settings-form>");
    expect(html).toContain("<caption>SKU filters</caption>");
    expect(html).toContain('aria-label="Healthy Meals SKUs"');
    expect(html).toContain("HEALTHY-A\nHEALTHY-B");
    expect(html).toContain('type="date" required data-date-field="planningDateFrom"');
    expect(html).toContain('type="submit">Save Editable Settings</button>');
  });

  it("renders loading and escaped failure messages without a form", () => {
    expect(renderEditableSettings(INITIAL_EDITABLE_SETTINGS_STATE)).toContain(
      "Loading Editable Settings…",
    );
    expect(
      renderEditableSettings({
        ...INITIAL_EDITABLE_SETTINGS_STATE,
        phase: "failed",
        message: "<Unavailable>",
      }),
    ).toContain("&lt;Unavailable&gt;");
    const empty = reduceEditableSettings(INITIAL_EDITABLE_SETTINGS_STATE, {
      type: "loaded",
      snapshot: { state: "empty" },
    }).state;
    expect(renderEditableSettings(empty)).toContain('role="status" data-empty-state');
    expect(renderEditableSettings(empty)).not.toContain("<form");
  });
});
