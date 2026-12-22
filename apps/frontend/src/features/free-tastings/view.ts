import { renderEmptyState } from "../../shared/presentation/empty-state.js";
import { renderDeliveryReport } from "../../shared/presentation/delivery.js";
import type { FreeTastingsViewModel } from "./view-model.js";

export function renderFreeTastings(viewModel: FreeTastingsViewModel): string {
  if (viewModel.phase === "loading") return "<p>Loading Free Tastings…</p>";
  const warning =
    viewModel.phase === "failed"
      ? '<p role="alert">Unable to refresh Free Tastings. Check sync and retry.</p>'
      : "";
  if (!viewModel.rows.length) return warning || renderEmptyState("No Free Tastings are available.");
  return (
    warning +
    renderDeliveryReport({
      caption: "Free Tasting Order Lines for the current planning range",
      labels: ["Line address", "Due date"],
      rows: viewModel.rows.map((row) => ({
        ...row,
        original: row.recurringDeliveryAddress,
        date: row.freeTastingDeliveryDate,
        detail: row.freeTastingDueDate,
      })),
    })
  );
}
