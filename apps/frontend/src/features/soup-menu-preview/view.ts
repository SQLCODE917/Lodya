import { escapeHtml } from "../../shared/presentation/html.js";
import { renderTableFrame } from "../../shared/presentation/table-frame.js";
import type { projectSoupDraft, projectSoupOptions } from "./view-model.js";

type Options = ReturnType<typeof projectSoupOptions>;

function options(items: Options["recipes"]): string {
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

export function renderSoupForm(model: Options): string {
  const recipes = options(model.recipes);
  return `<form>
    <fieldset>
      <legend>One soup for one delivery</legend>
      <label><span id="soup-line-label">Menu Order Line</span>
        <select name="lineId" aria-labelledby="soup-line-label" required>
          <option value="">Choose an Order Line</option>
          ${options(model.lines)}
        </select>
      </label>
      <label>Menu Service Date <input type="date" name="date" required></label>
      <label>Week 2 start date <input type="date" name="weekTwoStart" aria-describedby="soup-week-help"></label>
      <small id="soup-week-help">The Week 2 start classifies that date. Use the effective date from the kitchen schedule.</small>
      <label data-soup-week-checkbox><input type="checkbox" name="weekOne"> Week 1 confirmed for this date</label>
      <label>Confirmed soup portions <input type="number" name="portions" min="1" step="1"></label>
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

export function renderSoupDraft(model: ReturnType<typeof projectSoupDraft>): string {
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
    rows: [
      `<tr${model.warning ? ' data-status="warning"' : ""}>${model.cells.map((cell) => `<td>${escapeHtml(cell)}</td>`).join("")}</tr>`,
    ],
  });
}
