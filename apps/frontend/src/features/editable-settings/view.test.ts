import { describe, expect, it } from "vitest";
import { renderEditableSettings } from "./view.js";
import type { EditableSettingsViewModel } from "./view-model.js";
const vm: EditableSettingsViewModel = {
  phase: "ready",
  rows: [
    {
      label: "Healthy Meals",
      cell: {
        recordKey: "settings",
        key: "healthyMealSkus",
        label: "Healthy Meals SKUs",
        value: "<SKU>",
        kind: "multiline",
      },
    },
  ],
};
describe("Settings Renderer", () => {
  it("renders semantic setting rows without a separate form", () => {
    const html = renderEditableSettings(vm);
    expect(html).toContain("<caption>Workbook settings</caption>");
    expect(html).toContain("&lt;SKU&gt;");
    expect(html).toContain("data-edit-cell");
    expect(html).not.toContain("<form");
    expect(html).not.toContain("Save Editable Settings");
  });
  it("renders all page states", () => {
    expect(renderEditableSettings({ ...vm, phase: "loading" })).toContain("Loading");
    expect(renderEditableSettings({ ...vm, phase: "failed" })).toContain('role="alert"');
    expect(renderEditableSettings({ ...vm, rows: [] })).toContain("data-empty-state");
  });
});
