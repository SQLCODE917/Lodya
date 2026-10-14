import { describe, expect, it } from "vitest";
import { renderEditableCell, renderEditStatus } from "./editable-cell.js";

describe("Editable Cell markup", () => {
  it("renders escaped text and identity with native focus and a warning", () => {
    const html = renderEditableCell({
      recordKey: 'dish"',
      key: 'note"',
      label: "English <note>",
      value: "<text>",
      warning: "English name",
      status: "failed",
      kind: "multiline",
      required: true,
    });
    expect(html).toContain('tabindex="0"');
    expect(html).toContain("English &lt;note&gt;");
    expect(html).toContain("&lt;text&gt;");
    expect(html).toContain("Missing</span> English name");
    expect(html).toContain('data-save-state="failed"');
    expect(html).toContain('data-cell-required="true"');
    expect(html).toContain('data-cell-kind="multiline"');
    expect(html).not.toContain("<input");
  });
  it("renders ordinary values without a diagnostic and a stable status area", () => {
    const html = renderEditableCell({
      recordKey: "dish",
      key: "note",
      label: "Note",
      value: "text",
    });
    expect(html).toContain('data-save-state="saved"');
    expect(html).toContain('data-cell-kind="text"');
    expect(html).not.toContain("data-warning-marker");
    expect(renderEditStatus()).toContain('role="status"');
    expect(renderEditStatus()).toContain("data-retry-edits hidden");
  });
});
