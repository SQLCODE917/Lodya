import { renderEditableCell, renderEditStatus } from "../../shared/presentation/editable-cell.js";
import { renderEmptyState } from "../../shared/presentation/empty-state.js";
import { escapeHtml } from "../../shared/presentation/html.js";
import { renderTableFrame } from "../../shared/presentation/table-frame.js";
import type { EditableSettingsViewModel } from "./view-model.js";
export function renderEditableSettings(vm: EditableSettingsViewModel): string {
  if (vm.phase === "loading") return "<p>Loading Editable Settings…</p>";
  if (vm.phase === "failed") return '<p role="alert">Unable to load Editable Settings.</p>';
  if (vm.rows.length === 0) return renderEmptyState("No Editable Settings are available.");
  return `${renderEditStatus()}${renderTableFrame({ caption: "Workbook settings", headings: ["Setting", "Value"], rows: vm.rows.map((row) => `<tr data-record-row="settings"><th scope="row">${escapeHtml(row.label)}</th>${renderEditableCell(row.cell)}</tr>`) })}`;
}
