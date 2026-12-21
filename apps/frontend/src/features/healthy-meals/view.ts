import { renderEmptyState } from "../../shared/presentation/empty-state.js";
import { escapeHtml } from "../../shared/presentation/html.js";
import { renderTableFrame } from "../../shared/presentation/table-frame.js";
import type { HealthyMealsViewModel } from "./view-model.js";

const HEADINGS = [
  "firstName",
  "lastName",
  "shippingAddress",
  "phone",
  "orderNumber",
  "healthyMealsDeliveryDate",
  "healthyMealsNote",
  "lineItemProductName",
  "lineItemQuantity",
] as const;

export function renderHealthyMeals(viewModel: HealthyMealsViewModel): string {
  if (viewModel.phase === "loading") return "<p>Loading Healthy Meals…</p>";
  if (viewModel.phase === "catalog-required")
    return renderEmptyState(
      "Healthy Meals needs a saved Squarespace catalog. Check the sync status above.",
    );
  if (viewModel.phase === "failed") return '<p role="alert">Unable to load Healthy Meals.</p>';
  if (viewModel.rows.length === 0) return renderEmptyState("No Healthy Meal Orders are available.");
  const rows = viewModel.rows.map(
    (row) =>
      `<tr><th scope="row">${escapeHtml(row.firstName)}</th><td>${escapeHtml(row.lastName)}</td><td>${escapeHtml(row.shippingAddress)}</td><td>${escapeHtml(row.phone)}</td><td>${escapeHtml(row.orderNumber)}</td><td>${escapeHtml(row.healthyMealsDeliveryDate)}</td><td>${escapeHtml(row.healthyMealsNote)}</td><td>${escapeHtml(row.lineItemProductName)}</td><td>${escapeHtml(row.lineItemQuantity)}</td></tr>`,
  );
  return renderTableFrame({
    caption: "Healthy Meal Order Lines for the current planning range",
    headings: HEADINGS,
    rows,
  });
}
