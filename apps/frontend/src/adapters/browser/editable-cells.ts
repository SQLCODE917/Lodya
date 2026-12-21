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
  const nodes = new Map<
    string,
    {
      element: HTMLElement;
      value: HTMLElement | null;
      warning: HTMLElement | null;
      previous: { value: string; label: string; warning: string; status: string };
      latest: EditableCell | null;
    }
  >();
  for (const cell of container.querySelectorAll<HTMLElement>("[data-edit-cell]")) {
    values.set(cell, cell.querySelector("[data-cell-value]")?.textContent ?? "");
    nodes.set(JSON.stringify([cell.dataset.recordKey, cell.dataset.fieldKey]), {
      element: cell,
      value: cell.querySelector<HTMLElement>("[data-cell-value]"),
      warning: cell.querySelector<HTMLElement>("[data-cell-warning]"),
      previous: {
        value: values.get(cell) ?? "",
        label: cell.dataset.cellLabel ?? "",
        warning: cell.dataset.warningLabel ?? "",
        status: cell.dataset.saveState ?? "saved",
      },
      latest: null,
    });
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
      const node = nodes.get(
        JSON.stringify([active.cell.dataset.recordKey, active.cell.dataset.fieldKey]),
      );
      if (node !== undefined) {
        active.cell.dataset.saveState = node.latest?.status ?? node.previous.status;
        const warning = node.latest === null ? node.previous.warning : (node.latest.warning ?? "");
        if (node.warning !== null)
          node.warning.innerHTML = warning ? ` ${renderMissingMarker(warning)}` : "";
      }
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
      for (const cell of cells) {
        const node = nodes.get(JSON.stringify([cell.recordKey, cell.key]));
        if (node === undefined) continue;
        node.latest = cell;
        const { element, value, warning, previous } = node;
        values.set(element, cell.value);
        const draft = drafts.get(element);
        if (draft !== undefined && draftChanged(draft)) continue;
        // A schedule edit can move the day under a focused, untouched cell.
        if (active?.cell === element && active.input.value !== cell.value) {
          active.input.value = cell.value;
          drafts.set(element, beginDraft(cell.value));
          active.input.select();
        }
        if (previous.status !== (cell.status ?? "saved"))
          element.dataset.saveState = cell.status ?? "saved";
        if (previous.label !== cell.label) {
          element.dataset.cellLabel = cell.label;
          element.setAttribute("aria-label", cell.label);
        }
        if (value !== null && previous.value !== cell.value) {
          value.textContent = cell.value;
          value.hidden = false;
        }
        if (warning !== null && previous.warning !== (cell.warning ?? ""))
          warning.innerHTML = cell.warning ? ` ${renderMissingMarker(cell.warning)}` : "";
        node.previous = {
          value: cell.value,
          label: cell.label,
          warning: cell.warning ?? "",
          status: cell.status ?? "saved",
        };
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
