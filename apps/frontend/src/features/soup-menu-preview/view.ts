import { escapeHtml } from "../../shared/presentation/html.js";
import { renderTableFrame } from "../../shared/presentation/table-frame.js";
import type { projectSoupDraft, projectSoupOptions, projectSoupTotals } from "./view-model.js";

type Options = ReturnType<typeof projectSoupOptions>;

export function soupOptions(items: Options["recipes"]): string {
  return items
    .map(({ value, label }) => `<option value="${escapeHtml(value)}">${escapeHtml(label)}</option>`)
    .join("");
}

export function renderSoupPreview(): string {
  return `<details>
    <summary>Soup menu preview</summary>
    <div data-soup-form></div>
    <output data-soup-status role="status"></output>
    <div data-soup-result></div>
  </details>`;
}

function recipientInputs(lines: Options["lines"], field: "first" | "second"): string {
  const second = field === "second";
  return `
    <label>${second ? "Find second menu Order Line" : "Find menu Order Line"}
      <input type="search" data-soup-line-search="${field}">
    </label>
    <output data-soup-search-status="${field}" role="status"></output>
    <label><span id="soup-${field}-line-label">${second ? "Second Menu Order Line" : "Menu Order Line"}</span>
      <select name="${field}-lineId" aria-labelledby="soup-${field}-line-label" required>
        <option value="">Choose an Order Line</option>
        ${soupOptions(lines)}
      </select>
    </label>
    <label>${second ? "Second Week 2 start date" : "Week 2 start date"} <input type="date" name="${field}-weekTwoStart" aria-describedby="soup-week-help"></label>
    <label data-soup-week-checkbox><input type="checkbox" name="${field}-weekOne"> ${second ? "Second Week 1 confirmed for this date" : "Week 1 confirmed for this date"}</label>
    <label>${second ? "Second confirmed soup portions" : "Confirmed soup portions"} <input type="number" name="${field}-portions" min="1" step="1"></label>`;
}

export function renderSoupForm(model: Options): string {
  const recipes = soupOptions(model.recipes);
  return `<form>
    <fieldset>
      <legend>Soup for one Service Date</legend>
      <small>Search confirmed schedules by Order number, line ID, SKU, or recipient.</small>
      <label>Menu Service Date <input type="date" name="date" required></label>
      ${recipientInputs(model.lines, "first")}
      <small id="soup-week-help">Enter the confirmed Week 2 start for the recipient. This date classifies their Week 2 start.</small>
      <details data-soup-pair>
        <summary>Preview two recipients</summary>
        <template>
          <fieldset>
            <legend>Second recipient</legend>
            ${recipientInputs(model.lines, "second")}
          </fieldset>
        </template>
      </details>
      <small id="soup-approvals-help">Select approved soup Recipes for each week. Select a shared Recipe in both lists.</small>
      <label><span id="soup-week-one-label">Week 1 soups</span>
        <select name="weekOneRecipes" aria-labelledby="soup-week-one-label" aria-describedby="soup-approvals-help" multiple size="4">${recipes}</select>
      </label>
      <label><span id="soup-week-two-label">Week 2 soups</span>
        <select name="weekTwoRecipes" aria-labelledby="soup-week-two-label" aria-describedby="soup-approvals-help" multiple size="4">${recipes}</select>
      </label>
      <div><button type="submit">Preview soup menu</button></div>
    </fieldset>
  </form>`;
}

function renderRow(cells: readonly string[], warning = false): string {
  return `<tr${warning ? ' data-status="warning"' : ""}>${cells.map((cell) => `<td>${escapeHtml(cell)}</td>`).join("")}</tr>`;
}

export function renderSoupDraft(...drafts: ReturnType<typeof projectSoupDraft>[]): string {
  return renderTableFrame({
    caption: "Soup menu draft",
    headings: [
      "Service Date",
      "Recipient",
      "Meal Plan Day",
      "Menu Week",
      "Placement",
      "Portions",
      "Recipe or issue",
    ],
    rows: drafts.map(({ cells, warning }) => renderRow(cells, warning)),
  });
}

export function renderSoupTotals(totals: ReturnType<typeof projectSoupTotals>): string {
  if (totals.length === 0) return "";
  return renderTableFrame({
    caption: "Soup portion totals",
    headings: ["Recipe", "Portions"],
    rows: totals.map((cells) => renderRow(cells)),
  });
}

export function renderSoupApproval(): string {
  return '<button type="button" data-approve-soup>Approve Soup placements</button>';
}
