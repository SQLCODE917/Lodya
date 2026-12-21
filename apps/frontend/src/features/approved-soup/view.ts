import { escapeHtml } from "../../shared/presentation/html.js";
import { renderTableFrame } from "../../shared/presentation/table-frame.js";
import type { projectApprovedSoup } from "./view-model.js";

export function renderApprovedSoupForm() {
  return `<form>
    <label>Approved Soup date <input type="date" name="date" required></label>
    <button type="submit">Show approved Soup</button>
  </form>
  <output role="status"></output>
  <div data-approved-result></div>`;
}

export function renderApprovedSoup(model: ReturnType<typeof projectApprovedSoup>) {
  return renderTableFrame({
    caption: model.caption,
    headings: model.headings,
    rows: model.rows.map(
      (cells) => `<tr>${cells.map((cell) => `<td>${escapeHtml(cell)}</td>`).join("")}</tr>`,
    ),
  });
}
