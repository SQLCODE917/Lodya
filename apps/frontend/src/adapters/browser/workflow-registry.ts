import {
  acknowledgeRefresh,
  createRefreshState,
  invalidateViews,
  viewIsStale,
  viewVersion,
} from "../../shared/editing/refresh-state.js";
export type RefreshHandle = Readonly<{
  refresh(): Promise<boolean>;
  hasUnsaved?(): boolean;
  commitActive?(): void;
}>;

export function createWorkflowRegistry(dependencies: Readonly<Record<string, readonly string[]>>) {
  const handles = new Map<string, RefreshHandle>();
  const refreshing = new Set<string>();
  let state = createRefreshState();
  let selected = "recipes";
  let scheduled = false;

  async function refreshVisible() {
    const name = selected;
    const handle = handles.get(name);
    if (
      handle === undefined ||
      !viewIsStale(state, name) ||
      handle.hasUnsaved?.() === true ||
      refreshing.has(name)
    )
      return;
    const version = viewVersion(state, name);
    refreshing.add(name);
    let accepted = false;
    try {
      accepted = await handle.refresh();
      if (accepted) state = acknowledgeRefresh(state, name, version);
    } catch {
      /* A failed refresh remains stale for the next selection. */
    } finally {
      refreshing.delete(name);
    }
    if (accepted && viewIsStale(state, name)) schedule();
  }
  function schedule() {
    if (scheduled) return;
    scheduled = true;
    queueMicrotask(() => {
      scheduled = false;
      void refreshVisible();
    });
  }
  return {
    register(name: string, handle: RefreshHandle | null) {
      if (handle !== null) handles.set(name, handle);
      schedule();
    },
    select(name: string) {
      handles.get(selected)?.commitActive?.();
      selected = name;
      schedule();
    },
    accepted(source: string) {
      state = invalidateViews(state, dependencies[source] ?? []);
      schedule();
    },
    changed: schedule,
  };
}
