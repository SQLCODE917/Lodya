import { escapeHtml as html } from "./html.js";
import { renderTableFrame } from "./table-frame.js";

export function contactLabel(role: string | null) {
  switch (role) {
    case "shipping":
      return "Shipping contact";
    case "purchaser":
      return "Purchaser";
    case "recipient":
      return "Recipient";
    case "recorded":
      return "Recorded contact";
    default:
      return "No named contact";
  }
}
export function destinationLabel(source: string) {
  switch (source) {
    case "line":
      return "Line address";
    case "shipping":
      return "Shipping address";
    case "review":
      return "Review address";
    default:
      return "No delivery address";
  }
}
export function reviewLabel(fields: readonly string[]) {
  return fields.length
    ? `Review ${fields.map((field) => (field === "tasting" ? "tasting date" : field)).join(", ")}`
    : "";
}

type DeliveryRow = Readonly<
  Record<
    | "firstName"
    | "lastName"
    | "source"
    | "line"
    | "role"
    | "destination"
    | "phone"
    | "orderNumber"
    | "detail"
    | "date"
    | "lineItemProductName"
    | "lineItemQuantity"
    | "review"
    | "original",
    string
  >
>;
export function renderDeliveryReport({
  caption,
  labels,
  rows,
}: {
  caption: string;
  labels: [string, string];
  rows: readonly DeliveryRow[];
}) {
  return renderTableFrame({
    caption,
    headings: [
      "Order",
      "Contact",
      "Phone",
      "Destination",
      "Date",
      "Product",
      "Qty",
      labels[1],
      labels[0],
    ],
    rows: rows.map(
      (
        row,
      ) => `<tr><th scope="row">${html(row.orderNumber)}<small>Line ${html(row.line)}</small></th>
 <td>${html(row.firstName)} ${html(row.lastName)}<small>${html(row.role)}</small></td>
 <td>${html(row.phone || "—")}</td>
 <td>${html(row.destination)}<small>${html(row.source)}</small></td><td>${html(row.date || "—")}${row.review ? `<strong data-review>${html(row.review)}</strong>` : ""}</td>
 <td>${html(row.lineItemProductName)}</td><td>${html(row.lineItemQuantity)}</td>
 <td>${html(row.detail)}</td><td>${html(row.original || "—")}</td></tr>`,
    ),
  });
}
