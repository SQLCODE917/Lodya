import { renderEditableCell, renderEditStatus } from "../../shared/presentation/editable-cell.js";
import { renderEmptyState } from "../../shared/presentation/empty-state.js";
import { escapeHtml } from "../../shared/presentation/html.js";
import { renderTableFrame } from "../../shared/presentation/table-frame.js";
import type { MenuAssignmentsViewModel } from "./view-model.js";
export function renderMenuAssignments(vm: MenuAssignmentsViewModel): string {
  if (vm.phase === "loading") return "<p>Loading Menu Assignments…</p>";
  if (vm.phase === "failed") return '<p role="alert">Unable to load Menu Assignments.</p>';
  if (vm.rows.length === 0) return renderEmptyState("No Menu Assignments are available.");
  return `${renderEditStatus()}${renderTableFrame({
    caption: "Menu Assignments by Customer and Planning Day",
    headings: vm.headings,
    rows: vm.rows.map(
      (row) =>
        `<tr data-record-row="${escapeHtml(row.recordKey)}"><th scope="row" data-customer-label>${escapeHtml(row.customerDisplayName)}</th><td>${escapeHtml(row.position)}</td>${row.cells.map(renderEditableCell).join("")}</tr>`,
    ),
  })}`;
}
