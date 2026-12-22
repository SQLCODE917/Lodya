import { renderEmptyState } from "../../shared/presentation/empty-state.js";
import { renderDeliveryReport } from "../../shared/presentation/delivery.js";
import type { HealthyMealsViewModel } from "./view-model.js";

export function renderHealthyMeals(viewModel: HealthyMealsViewModel): string {
  if (viewModel.phase === "loading") return "<p>Loading Healthy Meals…</p>";
  if (viewModel.phase === "catalog-required")
    return renderEmptyState(
      "Healthy Meals needs a saved Squarespace catalog. Check the sync status above.",
    );
  const warning =
    viewModel.phase === "failed"
      ? '<p role="alert">Unable to refresh Healthy Meals. Check sync and retry.</p>'
      : "";
  if (!viewModel.rows.length)
    return warning || renderEmptyState("No Healthy Meal Orders are available.");
  return (
    warning +
    renderDeliveryReport({
      caption: "Healthy Meal Order Lines for the current planning range",
      labels: ["Shipping address", "Notes"],
      rows: viewModel.rows.map((row) => ({
        ...row,
        original: row.shippingAddress,
        date: row.healthyMealsDeliveryDate,
        detail: row.healthyMealsNote,
      })),
    })
  );
}
