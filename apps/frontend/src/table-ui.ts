export function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function renderEmptyState(message: string): string {
  return `<p role="status" data-empty-state>${escapeHtml(message)}</p>`;
}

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
