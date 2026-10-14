export type RefreshState = Readonly<{
  versions: Readonly<Record<string, number>>;
  refreshed: Readonly<Record<string, number>>;
}>;
export function createRefreshState(): RefreshState {
  return { versions: {}, refreshed: {} };
}
export function invalidateViews(state: RefreshState, names: readonly string[]): RefreshState {
  const versions = { ...state.versions };
  for (const name of names) versions[name] = (versions[name] ?? 0) + 1;
  return { ...state, versions };
}
export function viewVersion(state: RefreshState, name: string): number {
  return state.versions[name] ?? 0;
}
export function viewIsStale(state: RefreshState, name: string): boolean {
  return viewVersion(state, name) > (state.refreshed[name] ?? 0);
}
export function acknowledgeRefresh(
  state: RefreshState,
  name: string,
  version: number,
): RefreshState {
  return {
    ...state,
    refreshed: { ...state.refreshed, [name]: Math.max(state.refreshed[name] ?? 0, version) },
  };
}
