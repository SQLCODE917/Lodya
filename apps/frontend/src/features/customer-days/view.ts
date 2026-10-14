import { renderEditableCell, renderEditStatus } from "../../shared/presentation/editable-cell.js";
import { renderEmptyState } from "../../shared/presentation/empty-state.js";
import { escapeHtml } from "../../shared/presentation/html.js";
import { renderTableFrame } from "../../shared/presentation/table-frame.js";
import type { CustomerDaysViewModel } from "./view-model.js";
export function renderCustomerDays(viewModel: CustomerDaysViewModel): string {
  if (viewModel.phase === "loading") return "<p>Loading Customer Meal Plan Days…</p>";
  if (viewModel.phase === "failed")
    return '<p role="alert">Unable to load Customer Meal Plan Days.</p>';
  if (viewModel.rows.length === 0) return renderEmptyState("No Customers are available.");
  return `${renderEditStatus()}${renderTableFrame({ caption: "Customer Meal Plan Days", headings: viewModel.headings, rows: viewModel.rows.map((row) => `<tr data-record-row="${escapeHtml(row.recordKey)}">${row.cells.map(renderEditableCell).join("")}</tr>`) })}`;
}
