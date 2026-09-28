import { describe, expect, it } from "vitest";

import { renderEditableSettings } from "./view.js";
import type { EditableSettingsViewModel } from "./view-model.js";

const READY: EditableSettingsViewModel = {
  phase: "ready",
  message: "",
  skuFields: [
    {
      label: "Healthy Meals",
      field: "healthyMealSkus",
      value: "HEALTHY-A\nHEALTHY-B",
    },
  ],
  planningDateFrom: "2026-01-01",
  planningDateTo: "2026-01-07",
};

describe("Editable Settings Renderer", () => {
  it("renders a semantic table, native form, textareas, and date inputs", () => {
    const html = renderEditableSettings(READY);
    expect(html).toContain("<form data-settings-form>");
    expect(html).toContain("<caption>SKU filters</caption>");
    expect(html).toContain('aria-label="Healthy Meals SKUs"');
    expect(html).toContain("HEALTHY-A\nHEALTHY-B");
    expect(html).toContain('type="date" required data-date-field="planningDateFrom"');
    expect(html).toContain('type="submit">Save Editable Settings</button>');
    expect(renderEditableSettings({ ...READY, phase: "saving" })).toContain("<fieldset disabled>");
  });

  it("renders loading, escaped failure, and Empty States without a form", () => {
    expect(renderEditableSettings({ ...READY, phase: "loading", skuFields: [] })).toContain(
      "Loading Editable Settings…",
    );
    expect(
      renderEditableSettings({
        ...READY,
        phase: "failed",
        message: "<Unavailable>",
        skuFields: [],
      }),
    ).toContain("&lt;Unavailable&gt;");
    const empty = renderEditableSettings({ ...READY, phase: "empty", skuFields: [] });
    expect(empty).toContain('role="status" data-empty-state');
    expect(empty).not.toContain("<form");
  });
});
