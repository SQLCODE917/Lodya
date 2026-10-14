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
  refresh(): Promise<void>;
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
  } & WorkflowOptions,
): Promise<WorkflowHandle> {
  let records = new Map<string, RecordEdit<T>>();
  let editor: CellEditor | null = null;
  let localError: string | null = null;
  let loading = false;
  container.dataset.inlineTable = "true";
  const currentView = () => options.project([...records.values()], "ready");
  const hasUnsaved = () =>
    editor?.hasDraft() === true ||
    [...records.values()].some((state) => recordStatus(state) !== "saved");
  function status() {
    const states = [...records.values()];
    const error = localError ?? states.find((state) => state.error !== null)?.error ?? null;
    const saving = states.some((state) => recordStatus(state) === "saving");
    const unsaved = hasUnsaved();
    const message = container.querySelector<HTMLElement>("[data-edit-message]");
    if (message !== null)
      message.textContent =
        error ?? (saving ? "Saving changes…" : unsaved ? "Unsaved changes." : "All changes saved.");
    const retry = container.querySelector<HTMLButtonElement>("[data-retry-edits]");
    if (retry !== null)
      retry.hidden = !states.some((state) => ["failed", "unsaved"].includes(recordStatus(state)));
    options.changed?.();
  }
  function sync() {
    editor?.sync(options.cells(currentView()));
    for (const row of container.querySelectorAll<HTMLElement>("tr[data-record-row]")) {
      row.dataset.status =
        row.querySelector("[data-cell-warning]:not(:empty)") === null ? "ready" : "warning";
    }
    status();
  }
  async function send(key: string, snapshot: RecordEdit<T>) {
    try {
      const result = await options.save(snapshot.record);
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
    if (!(event.target as Element | null)?.closest("[data-retry-edits]")) return;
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
  window.addEventListener("beforeunload", onBeforeUnload);
  async function load() {
    if (loading || hasUnsaved()) return;
    loading = true;
    try {
      const loaded = await options.load();
      records = new Map(loaded.map((record) => [options.key(record), createRecordEdit(record)]));
      if (editor === null) {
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
    } catch {
      if (editor === null) container.innerHTML = options.render(options.project([], "failed"));
      else {
        localError = "Unable to refresh this table.";
        status();
      }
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
