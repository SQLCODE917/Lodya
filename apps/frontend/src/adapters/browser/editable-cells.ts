import {
  beginDraft,
  changeDraft,
  draftChanged,
  type CellDraft,
} from "../../shared/editing/record-state.js";
import type { EditableCell } from "../../shared/presentation/editable-cell.js";
import { renderMissingMarker } from "../../shared/presentation/missing-marker.js";

export type CellEditor = Readonly<{
  sync(cells: readonly EditableCell[]): void;
  commitActive(): void;
  hasDraft(): boolean;
  destroy(): void;
}>;

/* v8 ignore start -- Playwright owns native focus, selection, validation, and composition. */
export function bindEditableCells(
  container: HTMLElement,
  options: {
    commit(recordKey: string, fieldKey: string, value: string): void;
    invalid(message: string | null): void;
    changed(): void;
  },
): CellEditor {
  const drafts = new Map<HTMLElement, CellDraft>();
  const values = new Map<HTMLElement, string>();
  for (const cell of container.querySelectorAll<HTMLElement>("[data-edit-cell]")) {
    values.set(cell, cell.querySelector("[data-cell-value]")?.textContent ?? "");
  }
  let active: {
    cell: HTMLElement;
    input: HTMLInputElement | HTMLTextAreaElement;
    composing: boolean;
  } | null = null;

  function committedValue(cell: HTMLElement): string {
    return values.get(cell) ?? "";
  }
  function updateDraft() {
    if (active === null) return;
    const previous = drafts.get(active.cell) ?? beginDraft(committedValue(active.cell));
    drafts.set(active.cell, changeDraft(previous, active.input.value));
    options.changed();
  }
  function commit(): boolean {
    if (active === null || active.composing) return true;
    updateDraft();
    const { cell, input } = active;
    if (!input.checkValidity()) {
      cell.dataset.saveState = "failed";
      input.setAttribute("aria-invalid", "true");
      options.invalid(`${cell.dataset.cellLabel ?? "Cell"}: ${input.validationMessage}`);
      return false;
    }
    input.removeAttribute("aria-invalid");
    options.invalid(null);
    const draft = drafts.get(cell);
    if (draft !== undefined && draftChanged(draft)) {
      drafts.delete(cell);
      options.commit(cell.dataset.recordKey ?? "", cell.dataset.fieldKey ?? "", input.value);
    }
    drafts.set(cell, beginDraft(input.value));
    options.changed();
    return true;
  }
  function deactivate() {
    if (active === null) return;
    const { cell, input } = active;
    active = null;
    input.remove();
    cell.removeAttribute("data-editing");
    cell.tabIndex = 0;
    const draft = drafts.get(cell);
    if (draft !== undefined && draftChanged(draft)) {
      const content = cell.querySelector<HTMLElement>("[data-cell-value]");
      if (content !== null) {
        content.textContent = draft.value;
        content.hidden = false;
      }
    } else drafts.delete(cell);
  }
  function activate(cell: HTMLElement) {
    if (active?.cell === cell) return;
    if (active !== null) {
      commit();
      deactivate();
    }
    const kind = cell.dataset.cellKind;
    const input =
      kind === "multiline" ? document.createElement("textarea") : document.createElement("input");
    if (input instanceof HTMLInputElement) {
      input.type = kind === "date" ? "date" : "text";
      if (kind === "integer") {
        input.inputMode = "numeric";
        input.pattern = "[1-9][0-9]*";
      }
    }
    input.required = cell.dataset.cellRequired === "true";
    if (
      input instanceof HTMLInputElement &&
      input.type === "text" &&
      kind !== "integer" &&
      input.required
    ) {
      input.pattern = ".*\\S.*";
    }
    input.setAttribute("aria-label", cell.dataset.cellLabel ?? "Cell");
    input.value = drafts.get(cell)?.value ?? committedValue(cell);
    drafts.set(cell, drafts.get(cell) ?? beginDraft(input.value));
    active = { cell, input, composing: false };
    cell.tabIndex = -1;
    cell.dataset.editing = "true";
    cell.append(input);
    input.focus({ preventScroll: true });
    if (!(input instanceof HTMLInputElement) || input.type !== "date") input.select();
  }
  const onFocus = (event: FocusEvent) => {
    const target = event.target as Element | null;
    const cell = target?.closest<HTMLElement>("[data-edit-cell]");
    if (cell !== null && cell !== undefined) activate(cell);
  };
  const onBlur = (event: FocusEvent) => {
    if (active === null || event.target !== active.input) return;
    commit();
    deactivate();
  };
  const onInput = () => updateDraft();
  const onComposition = (event: CompositionEvent) => {
    if (active === null) return;
    active.composing = event.type === "compositionstart";
    if (!active.composing) updateDraft();
  };
  const onKey = (event: KeyboardEvent) => {
    if (
      active === null ||
      event.target !== active.input ||
      event.isComposing ||
      active.composing ||
      event.keyCode === 229
    )
      return;
    if (event.key === "Escape") {
      event.preventDefault();
      drafts.delete(active.cell);
      active.input.value = committedValue(active.cell);
      const display = active.cell.querySelector("[data-cell-value]");
      if (display !== null) display.textContent = active.input.value;
      active.input.removeAttribute("aria-invalid");
      options.invalid(null);
      options.changed();
    } else if (
      event.key === "Enter" &&
      !(event.shiftKey && active.input instanceof HTMLTextAreaElement)
    ) {
      event.preventDefault();
      commit();
    } else if (event.key === "Tab") {
      if (!commit()) {
        event.preventDefault();
        active.input.reportValidity();
        return;
      }
      const cells = Array.from(container.querySelectorAll<HTMLElement>("[data-edit-cell]"));
      const next = cells[cells.indexOf(active.cell) + (event.shiftKey ? -1 : 1)];
      if (next !== undefined) {
        event.preventDefault();
        next.focus();
      }
    }
  };
  container.addEventListener("focusin", onFocus);
  container.addEventListener("focusout", onBlur);
  container.addEventListener("input", onInput);
  container.addEventListener("compositionstart", onComposition);
  container.addEventListener("compositionend", onComposition);
  container.addEventListener("keydown", onKey);
  return {
    sync(cells) {
      const models = new Map(
        cells.map((cell) => [JSON.stringify([cell.recordKey, cell.key]), cell]),
      );
      for (const element of container.querySelectorAll<HTMLElement>("[data-edit-cell]")) {
        const cell = models.get(
          JSON.stringify([element.dataset.recordKey, element.dataset.fieldKey]),
        );
        if (cell !== undefined) values.set(element, cell.value);
        const draft = drafts.get(element);
        if (cell === undefined || (draft !== undefined && draftChanged(draft))) continue;
        element.dataset.saveState = cell.status ?? "saved";
        element.dataset.cellLabel = cell.label;
        element.setAttribute("aria-label", cell.label);
        const value = element.querySelector<HTMLElement>("[data-cell-value]");
        const warning = element.querySelector<HTMLElement>("[data-cell-warning]");
        if (value !== null) {
          value.textContent = cell.value;
          value.hidden = Boolean(cell.warning);
        }
        if (warning !== null)
          warning.innerHTML = cell.warning ? renderMissingMarker(cell.warning) : "";
      }
    },
    commitActive() {
      commit();
    },
    hasDraft() {
      return [...drafts.values()].some(draftChanged);
    },
    destroy() {
      container.removeEventListener("focusin", onFocus);
      container.removeEventListener("focusout", onBlur);
      container.removeEventListener("input", onInput);
      container.removeEventListener("compositionstart", onComposition);
      container.removeEventListener("compositionend", onComposition);
      container.removeEventListener("keydown", onKey);
    },
  };
}
/* v8 ignore stop */
