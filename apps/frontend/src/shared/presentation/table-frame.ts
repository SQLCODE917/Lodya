import { escapeHtml } from "./html.js";

export function renderTableFrame(
  options: Readonly<{
    caption: string;
    headings: readonly string[];
    rows: readonly string[];
  }>,
): string {
  const headings = options.headings
    .map((heading) => `<th scope="col">${escapeHtml(heading)}</th>`)
    .join("");
  return `<figure data-table-scroll>
    <table>
      <caption>${escapeHtml(options.caption)}</caption>
      <thead><tr>${headings}</tr></thead>
      <tbody>${options.rows.join("")}</tbody>
    </table>
  </figure>`;
}
