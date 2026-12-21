import { renderEditableCell, renderEditStatus } from "../../shared/presentation/editable-cell.js";
import { renderEmptyState } from "../../shared/presentation/empty-state.js";
import { escapeHtml } from "../../shared/presentation/html.js";
import { renderTableFrame } from "../../shared/presentation/table-frame.js";
import type { EditableSettingsViewModel } from "./view-model.js";
export function renderEditableSettings(vm: EditableSettingsViewModel): string {
  if (vm.phase === "loading") return "<p>Loading Editable Settings…</p>";
  if (vm.phase === "failed") return '<p role="alert">Unable to load Editable Settings.</p>';
  if (vm.rows.length === 0) return renderEmptyState("No Editable Settings are available.");
  const configured =
    vm.tasting?.map(
      ({ label, sku }) =>
        `<tr><th scope="row">${escapeHtml(label)}</th><td><code>${escapeHtml(sku)}</code></td></tr>`,
    ) ?? [];
  return `${renderTableFrame({ caption: "Order filters", headings: ["Setting", "Value"], rows: [...configured, ...vm.rows.map((row) => `<tr data-record-row="settings"><th scope="row">${escapeHtml(row.label)}</th>${renderEditableCell(row.cell)}</tr>`)] })}${renderEditStatus()}`;
}
