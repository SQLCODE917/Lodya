export type PackageRule =
  | Readonly<{ kind: "fixed"; days: number }>
  | Readonly<{ kind: "quantity" | "review"; min: number; max: number }>
  | Readonly<{ kind: "payment" }>;

export type PurchasedDays =
  | Readonly<{ kind: "fixed" | "quantity"; days: number }>
  | Readonly<{ kind: "payment" | "unknown" | "ambiguous" }>;

export const MAX_SERVICE_DAYS = 40;

function validDays(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isSafeInteger(value) &&
    value >= 1 &&
    value <= MAX_SERVICE_DAYS
  );
}

export function isPackageRule(value: unknown): value is PackageRule {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const rule = value as Record<string, unknown>;
  const size = Object.keys(rule).length;
  if (rule.kind === "payment") return size === 1;
  if (rule.kind === "fixed") return size === 2 && validDays(rule.days);
  return (
    (rule.kind === "quantity" || rule.kind === "review") &&
    size === 3 &&
    validDays(rule.min) &&
    validDays(rule.max) &&
    rule.min <= rule.max
  );
}

export function isPurchasedDays(value: unknown): value is PurchasedDays {
  if (!value || typeof value !== "object" || !("kind" in value)) return false;
  if (value.kind === "fixed" || value.kind === "quantity")
    return Object.keys(value).length === 2 && "days" in value && validDays(value.days);
  return (
    Object.keys(value).length === 1 &&
    (value.kind === "unknown" || value.kind === "payment" || value.kind === "ambiguous")
  );
}

export function resolvePurchasedDays(
  rule: PackageRule | undefined,
  quantity: number,
): PurchasedDays {
  if (!rule) return { kind: "unknown" };
  if (rule.kind === "payment") return rule;
  if (rule.kind === "fixed" && quantity === 1) return rule;
  if (
    (rule.kind === "quantity" || rule.kind === "review") &&
    validDays(quantity) &&
    quantity >= rule.min &&
    quantity <= rule.max
  )
    return rule.kind === "quantity" ? { kind: "quantity", days: quantity } : { kind: "unknown" };
  return { kind: "ambiguous" };
}
