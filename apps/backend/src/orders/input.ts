// Only schema field paths and fixed messages may appear in diagnostics.
export class OrderInputError extends Error {}

export function object(value: unknown, path: string): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value))
    throw new OrderInputError(path);
  return value as Record<string, unknown>;
}
export function array(value: unknown, path: string): unknown[] {
  if (!Array.isArray(value)) throw new OrderInputError(path);
  return value;
}
export function text(value: unknown, path: string): string {
  if (typeof value !== "string") throw new OrderInputError(path);
  return value;
}
export function optional(value: unknown, path: string): string | null {
  return value == null ? null : text(value, path);
}
export function quantity(value: unknown, path: string): number {
  if (typeof value !== "number") throw new OrderInputError(path);
  return value;
}
export function parseJson(body: string): unknown {
  try {
    return JSON.parse(body);
  } catch {
    throw new OrderInputError("INVALID_JSON");
  }
}
