import { renderButton } from "../../shared/presentation/button.js";
import { renderEmptyState } from "../../shared/presentation/empty-state.js";
import { escapeHtml as html } from "../../shared/presentation/html.js";
import { renderTableFrame } from "../../shared/presentation/table-frame.js";
import type { OrderLedgerViewModel, OrderDetails } from "./view-model.js";

function refreshWarning(phase: OrderLedgerViewModel["phase"]) {
  return phase === "failed"
    ? '<p role="alert">Unable to refresh Orders. Check sync and retry.</p>'
    : "";
}
export function renderOrderLedger({ phase, rows, filtered }: OrderLedgerViewModel): string {
  if (phase === "loading") return "<p>Loading Orders…</p>";
  const warning = refreshWarning(phase);
  if (!rows.length)
    return (
      warning ||
      renderEmptyState(filtered ? "No orders match this search." : "No Orders are available.")
    );
  return (
    warning +
    renderTableFrame({
      caption: "Orders and Order Lines in ledger order",
      headings: [
        "Order",
        "Line",
        "Product",
        "Qty",
        "Contact",
        "Destination",
        "Delivery",
        "Details",
      ],
      rows: rows.map((row) => {
        const dates = [row.day, row.date, row.tasting && `Tasting · ${row.tasting}`]
          .filter(Boolean)
          .join(" · ");
        return `<tr data-ledger-line="${row.line}"><td>${html(row.orderNumber)}</td><td>${row.line}</td>
 <td>${html(row.product)}<small>${html(row.sku)}</small></td><td>${html(row.quantity)}</td>
 <td><strong>${html(row.name)}</strong><small>${html(row.role)}</small>${html(row.phone)}</td>
 <td>${html(row.destination)}<small>${html(row.source)}</small></td>
 <td>${html(dates || "—")}${row.review ? `<strong data-review>${html(row.review)}</strong>` : ""}</td>
 <td>${renderButton("Details", { data: { "open-line": row.line }, compact: true, opensDialog: true, accessibleName: `Details for order ${row.orderNumber}, line ${row.line}` })}</td></tr>`;
      }),
    })
  );
}
function sections(values: OrderDetails["sections"]) {
  return values
    .map(
      ({ title, fields }) =>
        `<div><h4>${html(title)}</h4><dl>${fields.map(([name, value]) => `<dt>${html(name)}</dt><dd>${html(value)}</dd>`).join("")}</dl></div>`,
    )
    .join("");
}
export function renderDetails(view: OrderDetails) {
  return `<h3 id="order-title">${html(view.title)}</h3>${refreshWarning(view.phase)}<p>${html(view.product)}</p>
 ${view.issue ? `<p data-review>${html(view.issue)} Showing the original record.</p>` : ""}
 ${view.review.length ? `<div data-review>Confirm these answers with the purchaser before arranging delivery.${sections(view.review)}</div>` : ""}
 <div data-contact-grid>${sections(view.sections)}</div>`;
}
