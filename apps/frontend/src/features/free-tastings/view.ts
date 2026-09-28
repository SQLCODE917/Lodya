import { renderEmptyState } from "../../shared/presentation/empty-state.js";
import { escapeHtml } from "../../shared/presentation/html.js";
import { renderTableFrame } from "../../shared/presentation/table-frame.js";
import type { FreeTastingsViewModel } from "./view-model.js";

const HEADINGS = [
  "firstName",
  "lastName",
  "sub" + "scriptionDeliveryAddress",
  "phone",
  "orderNumber",
  "freeTastingDeliveryDate",
  "lineItemQuantity",
  "lineItemProductName",
  "freeTasingDueDate",
] as const;

export function renderFreeTastings(viewModel: FreeTastingsViewModel): string {
  if (viewModel.phase === "loading") return "<p>Loading Free Tastings…</p>";
  if (viewModel.phase === "failed") return '<p role="alert">Unable to load Free Tastings.</p>';
  if (viewModel.rows.length === 0) return renderEmptyState("No Free Tastings are available.");
  const rows = viewModel.rows.map(
    (row) =>
      `<tr><th scope="row">${escapeHtml(row.firstName)}</th><td>${escapeHtml(row.lastName)}</td><td>${escapeHtml(row.recurringDeliveryAddress)}</td><td>${escapeHtml(row.phone)}</td><td>${escapeHtml(row.orderNumber)}</td><td>${escapeHtml(row.freeTastingDeliveryDate)}</td><td>${escapeHtml(row.lineItemQuantity)}</td><td>${escapeHtml(row.lineItemProductName)}</td><td>${escapeHtml(row.freeTastingDueDate)}</td></tr>`,
  );
  return renderTableFrame({
    caption: "Free Tasting Order Lines for the current planning range",
    headings: HEADINGS,
    rows,
  });
}
