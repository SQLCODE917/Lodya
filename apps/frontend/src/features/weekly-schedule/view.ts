import { escapeHtml as esc } from "../../shared/presentation/html.js";
import { renderEditableCell } from "../../shared/presentation/editable-cell.js";
import { renderTableFrame } from "../../shared/presentation/table-frame.js";
import type { projectWeek, projectResults, projectSchedule } from "./view-model.js";

export function renderWeek(view: ReturnType<typeof projectWeek>) {
  const rows = view.rows.map(
    (row) =>
      `<tr><th scope="row" title="${esc(row.title)}">${esc(row.name)}<small>${esc(row.detail)}</small></th>${row.cells.map((cell) => (cell ? (view.readOnly ? `<td>${esc(cell.warning ?? cell.value)}</td>` : renderEditableCell(cell)) : '<td aria-label="No Sunday service"></td>')).join("")}</tr>`,
  );
  if (!rows.length)
    rows.push(
      view.readOnly
        ? '<tr><td colspan="9">No scheduled deliveries this week.</td></tr>'
        : '<tr><td colspan="9">No scheduled deliveries this week. Find an order above to add a customer.</td></tr>',
    );
  return renderTableFrame({ caption: view.caption, headings: view.headings, rows });
}

export function renderResults(view: ReturnType<typeof projectResults>) {
  if (!view.matches.length) return "<p>No matching orders.</p>";
  return (
    view.matches
      .map(
        (m) =>
          `<button type="button" data-line="${m.id}" ${m.blocked ? "disabled" : ""}><span>${esc(m.name)}<small>${esc(m.detail)}</small></span>${esc(m.action)}</button>`,
      )
      .join("") +
    (view.previous || view.next
      ? `<button type="button" data-page="-1" ${view.previous ? "" : "disabled"}>Previous matches</button> <button type="button" data-page="1" ${view.next ? "" : "disabled"}>More matches</button>`
      : "")
  );
}

export function renderSchedule(view: ReturnType<typeof projectSchedule>) {
  const selected = view.schedule?.customerId;
  const options = view.names.map((n) => `<option>${esc(n)}</option>`).join("");
  const customers = view.customers
    .map(
      (c) =>
        `<option data-customer value="${esc(c.customerId)}" ${c.customerId === selected ? "selected" : ""}>${esc(c.displayName)} (${esc(c.customerId)})</option>`,
    )
    .join("");
  const allowance = view.days ?? view.schedule?.deliveryAllowance ?? "";
  const confirm = view.conflict
    ? `I reviewed the change from ${view.schedule?.deliveryAllowance ?? "unconfirmed"} to ${view.days} deliveries`
    : view.allocate
      ? `Confirm allocation for ${view.quantity} units`
      : "";
  return `<fieldset><legend>${esc(view.order)}</legend>
  ${view.issue ? `<p data-issue>${esc(view.issue)}</p>` : ""}
  <label>Customer name<select required name="recipient">
    ${!selected && view.names.length !== 1 ? '<option value="">Choose a name</option>' : ""}
    ${options ? `<optgroup label="From order">${options}</optgroup>` : ""}
    ${customers ? `<optgroup label="Link existing customer">${customers}</optgroup>` : ""}
  </select></label>
  <label>First delivery<input required type="date" name="start" value="${esc(view.start)}"></label>
  ${view.days === null ? `<label>Confirmed deliveries<input type="number" name="allowance" min="1" max="${view.limit}" value="${allowance}" placeholder="Unconfirmed"></label>` : `<strong>${view.days} deliveries</strong>`}
  ${confirm ? `<label data-confirm><input type="checkbox" name="confirm" ${allowance !== "" ? "required" : ""}> ${esc(confirm)}</label>` : ""}
  <details ${view.schedule?.skippedDates.length ? "open" : ""}><summary>Skipped dates</summary>
    <label>Dates to skip<textarea name="skips" rows="2" placeholder="YYYY-MM-DD, one per line">${esc(view.schedule?.skippedDates.join("\n") ?? "")}</textarea></label>
  </details>
  <button type="submit">${view.schedule ? "Save schedule" : "Add to schedule"}</button>
  ${view.schedule ? `<button type="button" data-jump>Show first week</button>` : ""}
  </fieldset>`;
}
