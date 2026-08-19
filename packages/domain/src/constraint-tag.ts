const CONSTRAINT_TAG = /^[A-Z][A-Z0-9_]*$/;

export function isConstraintTag(value: string): boolean {
  return CONSTRAINT_TAG.test(value);
}
