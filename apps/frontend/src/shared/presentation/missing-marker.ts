import { escapeHtml } from "./html.js";

export function renderMissingMarker(label: string): string {
  return `<span data-warning-marker>Missing</span> ${escapeHtml(label)}`;
}
