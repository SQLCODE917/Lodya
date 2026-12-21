import { escapeHtml } from "../../shared/presentation/html.js";
export function renderFetchDetails(errors: readonly string[], warnings: readonly string[]) {
  function details(items: readonly string[], label: string) {
    if (!items.length) return "";
    const count = `${items.length} ${label}${items.length === 1 ? "" : "s"}`;
    return `<details data-diagnostics><summary>${count}</summary><ul>${items.map((text) => `<li>${escapeHtml(text)}</li>`).join("")}</ul></details>`;
  }
  return details(errors, "error") + details(warnings, "warning");
}
