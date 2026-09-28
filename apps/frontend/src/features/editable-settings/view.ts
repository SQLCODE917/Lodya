import { renderEmptyState } from "../../shared/presentation/empty-state.js";
import { escapeHtml } from "../../shared/presentation/html.js";
import { renderTableFrame } from "../../shared/presentation/table-frame.js";
import type { EditableSettingsViewModel } from "./view-model.js";

export function renderEditableSettings(viewModel: EditableSettingsViewModel): string {
  if (viewModel.phase === "empty") {
    return renderEmptyState("No Editable Settings are available.");
  }
  if (viewModel.skuFields.length === 0) {
    return `<p data-settings-message aria-live="polite">${escapeHtml(viewModel.message || "Loading Editable Settings…")}</p>`;
  }
  const rows = viewModel.skuFields.map(
    ({ label, field, value }) =>
      `<tr><th scope="row">${escapeHtml(label)}</th><td><textarea aria-label="${escapeHtml(label)} SKUs" data-sku-field="${field}" rows="5">${escapeHtml(value)}</textarea></td></tr>`,
  );
  return `<p data-settings-message aria-live="polite">${escapeHtml(viewModel.message)}</p>
    <form data-settings-form>
      <fieldset ${viewModel.phase === "saving" ? "disabled" : ""}>
        <legend>Edit Workbook settings</legend>
        ${renderTableFrame({ caption: "SKU filters", headings: ["Filter", "SKUs, one per line"], rows })}
        <label>Planning date from
          <input type="date" required data-date-field="planningDateFrom" value="${escapeHtml(viewModel.planningDateFrom)}">
        </label>
        <label>Planning date to
          <input type="date" required data-date-field="planningDateTo" value="${escapeHtml(viewModel.planningDateTo)}">
        </label>
        <button type="submit">Save Editable Settings</button>
      </fieldset>
    </form>`;
}
