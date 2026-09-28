import { renderEmptyState } from "../../shared/presentation/empty-state.js";
import { escapeHtml } from "../../shared/presentation/html.js";
import { renderTableFrame } from "../../shared/presentation/table-frame.js";
import type { CustomerDaysViewModel } from "./view-model.js";

export function renderCustomerDays(viewModel: CustomerDaysViewModel): string {
  if (viewModel.phase === "loading") return "<p>Loading Customer Meal Plan Days…</p>";
  if (viewModel.phase === "failed") {
    return `<p role="alert">${escapeHtml(viewModel.message || "Unable to load Customer Meal Plan Days.")}</p>`;
  }
  if (viewModel.rows.length === 0) return renderEmptyState("No Customers are available.");
  const rows = viewModel.rows.map(
    (row) =>
      `<tr><th scope="row"><input aria-label="Customer name ${escapeHtml(row.customerId)}" data-customer-name="${escapeHtml(row.customerId)}" value="${escapeHtml(row.displayName)}"></th>${row.days.map((day) => `<td><input type="number" min="1" step="1" aria-label="${escapeHtml(day.label)} for ${escapeHtml(row.displayName)}" data-customer-day="${escapeHtml(row.customerId)}" data-planning-day="${escapeHtml(day.day)}" value="${escapeHtml(day.value)}"></td>`).join("")}<td><button type="submit" data-save-customer="${escapeHtml(row.customerId)}">Save</button></td></tr>`,
  );
  return `<p data-customer-message aria-live="polite">${escapeHtml(viewModel.message)}</p><form data-customer-days-form>${renderTableFrame({ caption: "Customer Meal Plan Days", headings: viewModel.headings, rows })}</form>`;
}
