import { renderEmptyState } from "../../shared/presentation/empty-state.js";
import { escapeHtml } from "../../shared/presentation/html.js";
import { renderTableFrame } from "../../shared/presentation/table-frame.js";
import type { ProductionListViewModel } from "./view-model.js";

function renderWarnings(warnings: readonly string[]): string {
  return warnings.length === 0
    ? ""
    : `<ul data-diagnostics>${warnings.map((warning) => `<li>${escapeHtml(warning)}</li>`).join("")}</ul>`;
}

export function renderProductionList(viewModel: ProductionListViewModel): string {
  if (viewModel.phase === "loading") return "<p>Loading Production List…</p>";
  if (viewModel.phase === "failed") {
    return '<p role="alert">Unable to load Production List.</p>';
  }
  if (viewModel.empty) return renderEmptyState("No Production List entries are available.");
  const options = viewModel.options
    .map(
      (option) =>
        `<option value="${escapeHtml(option.value)}"${option.selected ? " selected" : ""}>${escapeHtml(option.label)}</option>`,
    )
    .join("");
  const rows = viewModel.rows.map(
    (row) =>
      `<tr><td>${escapeHtml(row.displayGroup)}</td><th scope="row">${escapeHtml(row.dishName)}</th><td>${escapeHtml(row.englishName)}</td><td>${escapeHtml(row.quantity)}</td><td>${escapeHtml(row.chinesePreparation)}</td><td>${escapeHtml(row.englishPreparation)}</td><td>${renderWarnings(row.warnings)}</td></tr>`,
  );
  return `<label for="production-list-day">Planning Day</label><select id="production-list-day" data-production-list-day>${options}</select>${renderTableFrame({ caption: viewModel.caption, headings: ["Display Group", "Chinese Dish", "English Dish", "Quantity", "Chinese Preparation", "English Preparation", "Warnings"], rows })}`;
}
