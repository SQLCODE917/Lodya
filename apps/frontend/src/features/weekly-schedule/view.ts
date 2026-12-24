import { escapeHtml as esc } from "../../shared/presentation/html.js";
import { renderEditableCell } from "../../shared/presentation/editable-cell.js";
import { renderTableFrame } from "../../shared/presentation/table-frame.js";
import { renderButton } from "../../shared/presentation/button.js";
import type { WeekCell, projectWeek, projectResults, projectSchedule } from "./view-model.js";

function rowAction(row: ReturnType<typeof projectWeek>["rows"][number]) {
  const { label, tooltip } = row.action;
  return renderButton(label, {
    compact: true,
    data: { closure: row.lineId, closed: row.closed },
    accessibleName: `${label} for ${row.name}`,
    tooltip,
  });
}

function renderDay(cell: WeekCell | null) {
  if (!cell) return '<td aria-label="No Sunday service"></td>';
  if (!cell.readOnly) return renderEditableCell(cell);
  const warning = cell.warning ? ` <small>${esc(cell.warning)}</small>` : "";
  return `<td data-history aria-label="${esc(cell.label)}">${esc(cell.value)}${warning}</td>`;
}

export function renderWeek(view: ReturnType<typeof projectWeek>) {
  const rows = view.rows.map(
    (row) =>
      `<tr><th scope="row"><span data-row-heading><span title="${esc(row.title)}">${esc(row.name)}</span>${view.readOnly ? "" : rowAction(row)}</span><small>${esc(row.detail)}</small></th>${row.cells.map(renderDay).join("")}</tr>`,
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
      .map((m) =>
        renderButton(m.action.label, {
          data: { line: m.id },
          disabled: m.blocked,
          context: { heading: m.name, detail: m.detail },
          ...(m.action.tooltip && { tooltip: m.action.tooltip }),
        }),
      )
      .join("") +
    (view.previous || view.next
      ? renderButton("Previous matches", { data: { page: -1 }, disabled: !view.previous }) +
        " " +
        renderButton("More matches", { data: { page: 1 }, disabled: !view.next })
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
  return `<fieldset><legend>${esc(view.order)}</legend>
  ${view.issue ? `<p data-issue>${esc(view.issue)}</p>` : ""}
  <label>Customer name<select required name="recipient">
    ${!selected && view.names.length !== 1 ? '<option value="">Choose a name</option>' : ""}
    ${options ? `<optgroup label="From order">${options}</optgroup>` : ""}
    ${customers ? `<optgroup label="Link existing customer">${customers}</optgroup>` : ""}
  </select></label>
<label>Delivery date<input required type="date" name="date" value="${esc(view.start)}"></label>
<label>Meal day<input required type="number" min="1" max="${view.limit}" name="day"></label>
${view.days !== null ? `<strong>${view.days} deliveries</strong>` : ""}
${renderButton(view.schedule ? "Save schedule" : "Add to schedule", { type: "submit" })}
${view.schedule?.days.length ? renderButton("Show first week", { data: { jump: null } }) : ""}
</fieldset>`;
}
