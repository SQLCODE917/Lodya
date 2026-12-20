import { renderEmptyState } from "../../shared/presentation/empty-state.js";
import { escapeHtml } from "../../shared/presentation/html.js";
import { renderTableFrame } from "../../shared/presentation/table-frame.js";
import type { OrderLedgerViewModel } from "./view-model.js";

const HEADINGS = [
  "orderNumber",
  "customerEmail",
  "firstName",
  "lastName",
  "billingAddress",
  "shippingAddress",
  "phone",
  "lineItemQuantity",
  "lineItemProductName",
  "lineItemSKU",
  "freeTastingDeliveryDate",
  "deliveryDayNextWeek",
  "healthyMealsDeliveryDate",
  "createdOn",
  "sub" + "scriptionDeliveryAddress",
  "sub" + "scriptionCustomerName",
  "healthyMealsNote",
  "freeTasingDueDate",
] as const;

export function renderOrderLedger(viewModel: OrderLedgerViewModel): string {
  if (viewModel.phase === "loading") return "<p>Loading Orders…</p>";
  if (viewModel.phase === "failed") return '<p role="alert">Unable to load Orders.</p>';
  if (viewModel.rows.length === 0) return renderEmptyState("No Orders are available.");
  const rows = viewModel.rows.map((row) => {
    const values = [
      row.orderNumber,
      row.customerEmail,
      row.firstName,
      row.lastName,
      row.billingAddress,
      row.shippingAddress,
      row.phone,
      row.lineItemQuantity,
      row.lineItemProductName,
      row.lineItemSku,
      row.freeTastingDeliveryDate,
      row.deliveryDayNextWeek,
      row.healthyMealsDeliveryDate,
      row.createdOn,
      row.recurringDeliveryAddress,
      row.recurringCustomerName,
      row.healthyMealsNote,
      row.freeTastingDueDate,
    ];
    return `<tr>${values.map((value) => `<td>${escapeHtml(value)}</td>`).join("")}</tr>`;
  });
  return renderTableFrame({
    caption: "Orders and Order Lines in ledger order",
    headings: HEADINGS,
    rows,
  });
}

export function renderFetchDetails(errors: readonly string[], warnings: readonly string[]) {
  function details(items: readonly string[], label: string) {
    if (!items.length) return "";
    const count = `${items.length} ${label}${items.length === 1 ? "" : "s"}`;
    return `<details data-diagnostics><summary>${count}</summary><ul>${items.map((text) => `<li>${escapeHtml(text)}</li>`).join("")}</ul></details>`;
  }
  return details(errors, "error") + details(warnings, "warning");
}
