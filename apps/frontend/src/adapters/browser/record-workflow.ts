import { setButtonState } from "./button.js";
import {
  acknowledgeRecord,
  commitRecord,
  createRecordEdit,
  failRecord,
  recordStatus,
  retryRecord,
  supersedeRecord,
  type RecordEdit,
} from "../../shared/editing/record-state.js";
import type { EditableCell } from "../../shared/presentation/editable-cell.js";
import { bindEditableCells, type CellEditor } from "./editable-cells.js";

export type SaveOutcome<T> =
  | Readonly<{ outcome: "saved"; record: T }>
  | Readonly<{ outcome: "failed"; message: string }>
  | Readonly<{ outcome: "superseded" }>;
export type WorkflowHandle = Readonly<{
  commitActive(): void;
  hasUnsaved(): boolean;
  refresh(): Promise<boolean>;
  destroy(): void;
}>;
export type WorkflowOptions = Readonly<{ accepted?(): void; changed?(): void }>;

/* v8 ignore start -- Playwright covers composition of native events and injected effects. */
export async function mountRecordWorkflow<T, V>(
  container: HTMLElement,
  options: {
    load(): Promise<readonly T[]>;
    key(record: T): string;
    change(record: T, fieldKey: string, value: string): T;
    save(record: T): Promise<SaveOutcome<T>>;
    project(records: readonly RecordEdit<T>[], phase: "loading" | "ready" | "failed"): V;
    render(viewModel: V): string;
    cells(viewModel: V): readonly EditableCell[];
    patch?(viewModel: V): void;
  } & WorkflowOptions,
): Promise<WorkflowHandle> {
  let records = new Map<string, RecordEdit<T>>();
  let editor: CellEditor | null = null;
  let localError: string | null = null;
  let loading = false;
  let retrying = false;
  let generation = 0;
  let leaveWarning = false;
  container.dataset.inlineTable = "true";
  const currentView = () => options.project([...records.values()], "ready");
  const hasUnsaved = () =>
    editor?.hasDraft() === true ||
    [...records.values()].some(
      (state) => state.pending.length > 0 || recordStatus(state) !== "saved",
    );
  function status() {
    const states = [...records.values()];
    const error = localError ?? states.find((state) => state.error !== null)?.error ?? null;
    const saving = states.some((state) => state.pending.length > 0);
    const unsaved = hasUnsaved();
    if (unsaved !== leaveWarning) {
      leaveWarning = unsaved;
      if (unsaved) window.addEventListener("beforeunload", onBeforeUnload);
      else window.removeEventListener("beforeunload", onBeforeUnload);
    }
    const message = container.querySelector<HTMLElement>("[data-edit-message]");
    if (message !== null)
      message.textContent =
        error ?? (saving ? "Saving changes…" : unsaved ? "Unsaved changes." : "All changes saved.");
    const retry = container.querySelector<HTMLButtonElement>("[data-retry-edits]");
    if (!saving) retrying = false;
    if (retry !== null) {
      setButtonState(retry, { busy: retrying });
      retry.hidden =
        !retrying && !states.some((state) => ["failed", "unsaved"].includes(recordStatus(state)));
    }
    options.changed?.();
  }
  function sync() {
    const view = currentView();
    const cells = options.cells(view);
    editor?.sync(cells);
    options.patch?.(view);
    const warnings = new Map<string, boolean>();
    for (const cell of cells)
      warnings.set(
        cell.recordKey,
        Boolean(cell.warning) || (warnings.get(cell.recordKey) ?? false),
      );
    for (const row of container.querySelectorAll<HTMLElement>("tr[data-record-row]")) {
      const status = warnings.get(row.dataset.recordRow ?? "") ? "warning" : "ready";
      if (row.dataset.status !== status) row.dataset.status = status;
    }
    status();
  }
  async function send(key: string, snapshot: RecordEdit<T>) {
    const epoch = generation;
    try {
      const result = await options.save(snapshot.record);
      if (epoch !== generation) return;
      const state = records.get(key);
      if (state === undefined) return;
      records.set(
        key,
        result.outcome === "saved"
          ? acknowledgeRecord(state, snapshot.attempt, result.record)
          : result.outcome === "failed"
            ? failRecord(state, snapshot.attempt, result.message)
            : supersedeRecord(state, snapshot.attempt),
      );
      if (result.outcome === "saved") options.accepted?.();
    } catch {
      if (epoch !== generation) return;
      const state = records.get(key);
      if (state !== undefined)
        records.set(
          key,
          failRecord(
            state,
            snapshot.attempt,
            "Unable to save changes. Your edits are retained. Retry when the local server is available.",
          ),
        );
    }
    sync();
  }
  function commit(key: string, field: string, value: string) {
    const state = records.get(key);
    if (state === undefined) return;
    const next = commitRecord(state, options.change(state.record, field, value));
    if (next === state) return;
    records.set(key, next);
    sync();
    void send(key, next);
  }
  const onRetry = (event: MouseEvent) => {
    if (retrying || !(event.target as Element | null)?.closest("[data-retry-edits]")) return;
    retrying = true;
    for (const [key, state] of records)
      if (["failed", "unsaved"].includes(recordStatus(state))) {
        const next = retryRecord(state);
        records.set(key, next);
        void send(key, next);
      }
    sync();
  };
  const onBeforeUnload = (event: BeforeUnloadEvent) => {
    editor?.commitActive();
    if (hasUnsaved()) {
      event.preventDefault();
      event.returnValue = "";
    }
  };
  container.addEventListener("click", onRetry);
  async function load() {
    if (loading || hasUnsaved()) return false;
    loading = true;
    try {
      const loaded = await options.load();
      if (hasUnsaved()) return false;
      localError = null;
      const previousKeys = JSON.stringify([...records.keys()]);
      generation += 1;
      records = new Map(loaded.map((record) => [options.key(record), createRecordEdit(record)]));
      if (editor === null || previousKeys !== JSON.stringify([...records.keys()])) {
        editor?.destroy();
        container.innerHTML = options.render(currentView());
        editor = bindEditableCells(container, {
          commit,
          invalid(message) {
            localError = message;
            status();
          },
          changed: status,
        });
      } else sync();
      return true;
    } catch {
      if (editor === null) container.innerHTML = options.render(options.project([], "failed"));
      else {
        localError = "Unable to refresh this table.";
        status();
      }
      return false;
    } finally {
      loading = false;
      container.setAttribute("aria-busy", "false");
    }
  }
  await load();
  return {
    commitActive() {
      editor?.commitActive();
    },
    hasUnsaved,
    refresh: load,
    destroy() {
      editor?.destroy();
      container.removeEventListener("click", onRetry);
      window.removeEventListener("beforeunload", onBeforeUnload);
    },
  };
}
/* v8 ignore stop */
