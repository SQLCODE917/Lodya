import { renderEmptyState } from "../../shared/presentation/empty-state.js";
import { escapeHtml } from "../../shared/presentation/html.js";
import { renderMissingMarker } from "../../shared/presentation/missing-marker.js";
import { renderTableFrame } from "../../shared/presentation/table-frame.js";
import type { ProductionListViewModel } from "./view-model.js";

type ProductionListRow = ProductionListViewModel["rows"][number];

function renderChineseDish(row: ProductionListRow): string {
  const warnings = [
    row.warnings.missingRecipe ? renderMissingMarker("Recipe") : "",
    row.warnings.missingChineseName ? renderMissingMarker("Chinese name") : "",
  ]
    .filter(Boolean)
    .join(" ");
  return `${escapeHtml(row.dishName)}${warnings === "" ? "" : ` ${warnings}`}`;
}

function renderEnglishDish(row: ProductionListRow): string {
  return row.warnings.missingEnglishName
    ? renderMissingMarker("English name")
    : escapeHtml(row.englishName);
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
      `<tr data-status="${row.status}"><td>${escapeHtml(row.displayGroup)}</td><th scope="row">${renderChineseDish(row)}</th><td>${renderEnglishDish(row)}</td><td>${escapeHtml(row.quantity)}</td><td>${escapeHtml(row.chinesePreparation)}</td><td>${escapeHtml(row.englishPreparation)}</td></tr>`,
  );
  return `<label for="production-list-day">Planning Day</label><select id="production-list-day" data-production-list-day>${options}</select>${renderTableFrame({ caption: viewModel.caption, headings: ["Display Group", "Chinese Dish", "English Dish", "Quantity", "Chinese Preparation", "English Preparation"], rows })}`;
}
