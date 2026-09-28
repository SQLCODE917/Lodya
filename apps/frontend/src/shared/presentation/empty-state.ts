import { escapeHtml } from "./html.js";

export function renderEmptyState(message: string): string {
  return `<p role="status" data-empty-state>${escapeHtml(message)}</p>`;
}
