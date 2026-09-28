import { renderEmptyState } from "../../shared/presentation/empty-state.js";
import { escapeHtml } from "../../shared/presentation/html.js";
import { renderTableFrame } from "../../shared/presentation/table-frame.js";
import type { CustomerMenusViewModel } from "./view-model.js";

function renderItems(row: CustomerMenusViewModel["rows"][number]): string {
  if (row.items.length === 0) return "<span>No dishes</span>";
  return `<ol>${row.items
    .map(
      (item) =>
        `<li data-menu-position="${escapeHtml(item.position)}">${escapeHtml(item.dishName)}${item.missingRecipe ? ' <small role="status">Missing Recipe</small>' : ""}</li>`,
    )
    .join("")}</ol>`;
}

export function renderCustomerMenus(viewModel: CustomerMenusViewModel): string {
  if (viewModel.phase === "loading") return "<p>Loading Customer Menus…</p>";
  if (viewModel.phase === "failed") return '<p role="alert">Unable to load Customer Menus.</p>';
  if (viewModel.rows.length === 0) return renderEmptyState("No Customer Menus are available.");
  const rows = viewModel.rows.map(
    (row) =>
      `<tr><th scope="row">${escapeHtml(row.displayName)}</th><td>${escapeHtml(row.mealPlanDay)}</td><td>${renderItems(row)}</td></tr>`,
  );
  const options = viewModel.options
    .map(
      (option) =>
        `<option value="${escapeHtml(option.value)}"${option.selected ? " selected" : ""}>${escapeHtml(option.label)}</option>`,
    )
    .join("");
  return `<label for="customer-menu-day">Planning Day</label><select id="customer-menu-day" data-customer-menu-day>${options}</select>${renderTableFrame({ caption: viewModel.caption, headings: ["Customer", "Meal Plan Day", "Dishes"], rows })}`;
}
