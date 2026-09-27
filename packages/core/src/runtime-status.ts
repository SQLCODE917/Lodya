export const RUNTIME_STATUS = Object.freeze({
  status: "ready",
  store: "sqlite",
} as const);

export type RuntimeStatus = typeof RUNTIME_STATUS;

export function isRuntimeStatus(value: unknown): value is RuntimeStatus {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const candidate = value as Record<string, unknown>;
  return (
    Object.keys(candidate).length === 2 &&
    candidate.status === RUNTIME_STATUS.status &&
    candidate.store === RUNTIME_STATUS.store
  );
}
