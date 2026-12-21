import { escapeHtml } from "../../shared/presentation/html.js";
import { renderTableFrame } from "../../shared/presentation/table-frame.js";
import type { projectDemandTables, projectScheduleEditor } from "./view-model.js";

type Editor = ReturnType<typeof projectScheduleEditor>;
type Tables = ReturnType<typeof projectDemandTables>;

function renderOptions(options: Editor["lines"]): string {
  return options
    .map(
      ({ value, label, selected }) =>
        `<option value="${escapeHtml(value)}"${selected ? " selected" : ""}>${escapeHtml(label)}</option>`,
    )
    .join("");
}

export function renderScheduleEditor(model: Editor): string {
  const canSave = model.selected && model.recipients.length > 0;
  return `
    <fieldset>
      <legend>Review an Order Line</legend>
      <label><span id="schedule-order-line-label">Order Line</span>
        <select name="lineId" aria-labelledby="schedule-order-line-label" required>
          <option value="">Choose an Order Line</option>
          ${renderOptions(model.lines)}
        </select>
      </label>
      ${model.selected ? `<p>${escapeHtml(model.product)}${model.unresolved ? ` · ${escapeHtml(model.unresolved)}` : ""}</p>` : ""}
      <label><span id="schedule-recipient-label">Recipient</span>
        <select name="customerId" aria-labelledby="schedule-recipient-label" required${canSave ? "" : " disabled"}>
          <option value="">Choose a Customer</option>
          ${renderOptions(model.recipients)}
        </select>
      </label>
      <label>First Service Date
        <input type="date" name="start" required value="${escapeHtml(model.start)}"${canSave ? "" : " disabled"}>
      </label>
      <label>Confirmed deliveries
        <input type="number" min="1" step="1" name="allowance" value="${escapeHtml(model.allowance)}"
          aria-describedby="delivery-allowance-help"${canSave && !model.multipleUnits ? "" : " disabled"}>
      </label>
      <small id="delivery-allowance-help">Use the confirmed count for this Order Line. Leave it blank if the allowance is unknown.</small>
      <label>Skipped dates
        <textarea name="skips" rows="2" aria-describedby="skip-date-help"${canSave ? "" : " disabled"}>${escapeHtml(model.skips)}</textarea>
      </label>
      <small id="skip-date-help">Enter dates as YYYY-MM-DD, one per line.</small>
      <div><button type="submit"${canSave ? "" : " disabled"}>Save schedule</button></div>
    </fieldset>`;
}

export function renderScheduleWorkflow(): string {
  return `
    <form data-schedule-editor></form>
    <output data-schedule-status role="status"></output>
    <form data-demand-range>
      <fieldset>
        <legend>Demand preview</legend>
        <label>Demand from <input name="from" type="date" required></label>
        <label>Demand through <input name="through" type="date" required></label>
        <div><button type="submit">Preview demand</button></div>
      </fieldset>
    </form>
    <output data-demand-status role="status"></output>
    <div data-demand-tables></div>`;
}

function renderRow({ cells, warning }: Tables["demand"][number]): string {
  const content = cells.map((cell) => `<td>${escapeHtml(cell)}</td>`).join("");
  return `<tr${warning ? ' data-status="warning"' : ""}>${content}</tr>`;
}

export function renderDemandTables(model: Tables): string {
  const demand =
    model.demand.length > 0
      ? renderTableFrame({
          caption: "Dated meal demand",
          headings: ["Service Date", "Recipient", "Meal Plan Day", "Order Lines", "Status"],
          rows: model.demand.map(renderRow),
        })
      : "";
  return (
    demand +
    renderTableFrame({
      caption: "Unresolved Order Lines",
      headings: ["Order Line", "Product", "Reason"],
      rows:
        model.unresolved.length > 0
          ? model.unresolved.map(renderRow)
          : ['<tr><td colspan="3">No unresolved Order Lines.</td></tr>'],
    })
  );
}
