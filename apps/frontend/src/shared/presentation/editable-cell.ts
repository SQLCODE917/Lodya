import type { EditStatus } from "../editing/record-state.js";
import { renderButton } from "./button.js";
import { escapeHtml } from "./html.js";
import { renderMissingMarker } from "./missing-marker.js";

export type EditableCell = Readonly<{
  recordKey: string;
  key: string;
  label: string;
  value: string;
  kind?: "text" | "multiline" | "integer" | "date";
  required?: boolean;
  warning?: string | null;
  status?: EditStatus;
}>;

export function renderEditableCell(cell: EditableCell): string {
  return `<td tabindex="0" data-edit-cell data-record-key="${escapeHtml(cell.recordKey)}" data-field-key="${escapeHtml(cell.key)}" data-cell-label="${escapeHtml(cell.label)}" data-warning-label="${escapeHtml(cell.warning ?? "")}" data-cell-kind="${cell.kind ?? "text"}" data-cell-required="${cell.required === true}" data-save-state="${cell.status ?? "saved"}" aria-label="${escapeHtml(cell.label)}">
    <span data-cell-content><span data-cell-value>${escapeHtml(cell.value)}</span><span data-cell-warning>${cell.warning ? ` ${renderMissingMarker(cell.warning)}` : ""}</span></span>
  </td>`;
}

export function renderEditStatus(): string {
  return `<div data-edit-status><span role="status" aria-live="polite" data-edit-message>All changes saved.</span>${renderButton("Retry", { data: { "retry-edits": null }, hidden: true })}</div>`;
}
