import { renderEditableCell, renderEditStatus } from "../../shared/presentation/editable-cell.js";
import { renderEmptyState } from "../../shared/presentation/empty-state.js";
import { escapeHtml } from "../../shared/presentation/html.js";
import { renderTableFrame } from "../../shared/presentation/table-frame.js";
import type { RecipeCatalogViewModel } from "./view-model.js";

export function renderRecipeCatalog(viewModel: RecipeCatalogViewModel): string {
  if (viewModel.phase === "loading") return "<p>Loading Recipes…</p>";
  if (viewModel.phase === "failed") return '<p role="alert">Unable to load Recipes.</p>';
  if (viewModel.rows.length === 0) return renderEmptyState("No Recipes are available.");
  return `${renderEditStatus()}${renderTableFrame({
    caption: "Recipes",
    headings: viewModel.headings,
    rows: viewModel.rows.map(
      (row) =>
        `<tr data-record-row="${escapeHtml(row.recordKey)}" data-status="${row.warning ? "warning" : "ready"}">${row.cells.map((cell) => (cell.key.startsWith("readonly:") ? "<td></td>" : renderEditableCell(cell))).join("")}</tr>`,
    ),
  })}`;
}
