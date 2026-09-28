import { renderEmptyState } from "../../shared/presentation/empty-state.js";
import { escapeHtml } from "../../shared/presentation/html.js";
import { renderTableFrame } from "../../shared/presentation/table-frame.js";
import type { MenuAssignmentsViewModel } from "./view-model.js";

export function renderMenuAssignments(viewModel: MenuAssignmentsViewModel): string {
  if (viewModel.phase === "loading") return "<p>Loading Menu Assignments…</p>";
  if (viewModel.phase === "failed") {
    return `<p role="alert">${escapeHtml(viewModel.message || "Unable to load Menu Assignments.")}</p>`;
  }
  if (viewModel.rows.length === 0) {
    return renderEmptyState("No Menu Assignments are available.");
  }
  const rows = viewModel.rows.map(
    (row) =>
      `<tr><th scope="row">${escapeHtml(row.customerDisplayName)}</th><td>${escapeHtml(row.position)}</td><td><input type="number" min="1" step="1" aria-label="Display Group for ${escapeHtml(row.customerDisplayName)} position ${escapeHtml(row.position)}" data-menu-group="${escapeHtml(row.menuPositionId)}" value="${escapeHtml(row.displayGroup)}"></td>${row.assignments.map((assignment) => `<td><input aria-label="${escapeHtml(assignment.label)} for ${escapeHtml(row.customerDisplayName)} position ${escapeHtml(row.position)}" data-menu-dish="${escapeHtml(row.menuPositionId)}" data-planning-day="${escapeHtml(assignment.day)}" value="${escapeHtml(assignment.dishName)}">${assignment.missingRecipe ? '<small role="status">Missing Recipe</small>' : ""}</td>`).join("")}<td><button type="submit" data-save-menu-position="${escapeHtml(row.menuPositionId)}">Save</button></td></tr>`,
  );
  return `<p data-menu-message aria-live="polite">${escapeHtml(viewModel.message)}</p><form data-menu-assignments-form>${renderTableFrame({ caption: "Menu Assignments by Customer and Planning Day", headings: viewModel.headings, rows })}</form>`;
}
