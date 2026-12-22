import {
  acknowledgeRefresh,
  createRefreshState,
  invalidateViews,
  viewIsStale,
  viewVersion,
} from "../../shared/editing/refresh-state.js";
export type RefreshHandle = Readonly<{
  refresh(current: () => boolean): Promise<boolean>;
  replacePending?: boolean;
  hasUnsaved?(): boolean;
  commitActive?(): void;
}>;

export function createWorkflowRegistry(dependencies: Readonly<Record<string, readonly string[]>>) {
  const handles = new Map<string, RefreshHandle>();
  const refreshing = new Map<string, number>();
  let state = createRefreshState();
  let selected = "recipes";
  let scheduled = false;

  async function refreshVisible() {
    const name = selected;
    const handle = handles.get(name);
    if (handle === undefined || !viewIsStale(state, name) || handle.hasUnsaved?.() === true) return;
    const version = viewVersion(state, name);
    const pending = refreshing.get(name);
    if (pending !== undefined && (!handle.replacePending || pending === version)) return;
    refreshing.set(name, version);
    const current = () => viewVersion(state, name) === version;
    let accepted = false;
    try {
      accepted = await handle.refresh(current);
      if (accepted) state = acknowledgeRefresh(state, name, version);
    } catch {
      /* A failed refresh remains stale for the next selection. */
    } finally {
      if (refreshing.get(name) === version) refreshing.delete(name);
    }
    if (!current() && !handle.replacePending) schedule();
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
