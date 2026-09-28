import { escapeHtml } from "../../shared/presentation/html.js";
import type { ApplicationNavigationViewModel } from "./view-model.js";

export function renderApplicationNavigation(viewModel: ApplicationNavigationViewModel): string {
  const links = viewModel.links
    .map(
      ({ href, label, current }) =>
        `<li><a href="${escapeHtml(href)}"${current ? ' aria-current="page"' : ""}>${escapeHtml(label)}</a></li>`,
    )
    .join("");
  return `<ul>${links}</ul>`;
}
