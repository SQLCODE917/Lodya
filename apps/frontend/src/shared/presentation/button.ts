import { escapeHtml } from "./html.js";

type ButtonOptions = Readonly<{
  type?: "button" | "submit";
  tooltip?: string;
  accessibleName?: string;
  opensDialog?: boolean;
  compact?: boolean;
  disabled?: boolean;
  hidden?: boolean;
  data?: Readonly<Record<string, string | number | boolean | null>>;
  context?: { heading: string; detail: string };
}>;

/** Dynamic controls share the same native button styles and behavior as the application shell. */
export function renderButton(label: string, options: ButtonOptions = {}) {
  const attrs = [`type="${options.type ?? "button"}"`];
  for (const [key, value] of Object.entries(options.data ?? {})) {
    if (!/^[a-z][a-z0-9-]*$/.test(key)) throw Error("Invalid button data attribute");
    attrs.push(value === null ? `data-${key}` : `data-${key}="${escapeHtml(String(value))}"`);
  }
  if (options.hidden) attrs.push("hidden");
  if (options.disabled) attrs.push("disabled");
  if (options.compact) attrs.push("data-compact");
  if (options.opensDialog) attrs.push('aria-haspopup="dialog"');
  if (options.accessibleName) attrs.push(`aria-label="${escapeHtml(options.accessibleName)}"`);
  if (options.tooltip) attrs.push(`aria-description="${escapeHtml(options.tooltip)}"`);
  const context = options.context
    ? `<span>${escapeHtml(options.context.heading)}<small>${escapeHtml(options.context.detail)}</small></span>`
    : "";
  return `<button ${attrs.join(" ")}>${context}${escapeHtml(label)}</button>`;
}
