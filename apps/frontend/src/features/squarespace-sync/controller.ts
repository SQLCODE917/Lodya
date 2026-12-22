import type { OrderFetchReport, CatalogSyncReport } from "@lodya/core";

export type SyncResult = Readonly<{
  report: OrderFetchReport | null;
  catalog: CatalogSyncReport | null;
}>;
export type SyncState = Readonly<{ intake: "pending" | SyncResult; ledgerFailed: boolean }>;

export const INITIAL_SYNC: SyncState = { intake: "pending", ledgerFailed: false };

export function retrySync(state: SyncState): SyncState | null {
  return state.intake === "pending" ? null : { ...state, intake: "pending" };
}

export function finishSync(state: SyncState, intake: SyncResult) {
  const { report, catalog } = intake;
  const invalidate: "orders" | "catalog" | null =
    report === null || report.changed || state.ledgerFailed
      ? "orders"
      : catalog === null || (catalog.status === "updated" && catalog.mealSkusChanged)
        ? "catalog"
        : null;
  return { state: { ...state, intake }, invalidate };
}
