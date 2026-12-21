import { escapeHtml as esc } from "../../shared/presentation/html.js";
import { renderEditableCell } from "../../shared/presentation/editable-cell.js";
import { renderTableFrame } from "../../shared/presentation/table-frame.js";
import type { projectWeek, projectResults, projectNewSchedule } from "./view-model.js";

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

export function renderNewSchedule(view: ReturnType<typeof projectNewSchedule>) {
  return `<fieldset><legend>${esc(view.order)}</legend>
  <label>Customer name<select required name="recipient">${view.names.length > 1 ? '<option value="">Choose a name</option>' : ""}${view.names.map((n) => `<option>${esc(n)}</option>`).join("")}</select></label>
  <label>First delivery<input required type="date" name="start" value="${esc(view.start)}"></label>
  ${view.days === null ? `<label>Confirmed deliveries<input required type="number" name="allowance" min="1" max="${view.limit}"></label>` : `<strong>${view.days} deliveries</strong>`}
  ${view.allocate ? `<label><input type="checkbox" name="confirm" required> Confirm allocation for ${view.quantity} units</label>` : ""}
  <button type="submit">Add to schedule</button>
  </fieldset>`;
}
