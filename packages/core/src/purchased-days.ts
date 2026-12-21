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

function resolvePurchasedDays(rule: PackageRule | undefined, quantity: number): PurchasedDays {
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

export type SchedulePurchaseOrigin = "workbook" | "manual" | "squarespace";

type PurchaseEvidence = Readonly<{
  origin: SchedulePurchaseOrigin;
  rule: PackageRule | null;
  purchase: PurchasedDays;
  quantity: number;
}>;

type AllowanceInput =
  | Readonly<{ kind: "unscheduled" }>
  | Readonly<{ kind: "saved"; allowance: number | null }>
  | Readonly<{
      kind: "proposed";
      allowance: number | null;
      confirmed: boolean;
      resolvesConflict: boolean;
    }>;

type AllowanceOutcome =
  | Readonly<{ status: "confirmed"; days: number; reason: null }>
  | Readonly<{ status: "payment"; days: 0; reason: string }>
  | Readonly<{ status: "review" | "conflict" | "rejected"; days: null; reason: string }>;

export type EntitlementDecision = Readonly<{
  evidence: PurchaseEvidence;
  requiresAllocation: boolean;
}> &
  AllowanceOutcome;

const MULTIPLE_UNITS = "Quantity allocation required for multiple purchased units";

export function schedulePurchaseEvidence(
  origin: SchedulePurchaseOrigin,
  sku: string,
  quantity: number,
  rules: ReadonlyMap<string, PackageRule>,
): PurchaseEvidence {
  const rule = origin === "squarespace" ? rules.get(sku) : undefined;
  return { origin, rule: rule ?? null, purchase: resolvePurchasedDays(rule, quantity), quantity };
}

export function decideScheduleEntitlement(
  evidence: PurchaseEvidence,
  input: AllowanceInput,
): EntitlementDecision {
  const { purchase, quantity } = evidence;
  const allowance = input.kind === "unscheduled" ? null : input.allowance;
  const requiresAllocation = quantity !== 1 && !("days" in purchase) && purchase.kind !== "payment";
  const details = { evidence, requiresAllocation };
  const pending = (
    status: "review" | "conflict" | "rejected",
    reason: string,
  ): EntitlementDecision => ({ ...details, status, days: null, reason });

  const invalidAllowance =
    allowance === null || validDays(allowance)
      ? null
      : Number.isSafeInteger(allowance) && allowance > MAX_SERVICE_DAYS
        ? "Confirm at most 40 deliveries."
        : "Enter a positive whole number of confirmed deliveries or leave it blank.";
  if (input.kind === "proposed" && invalidAllowance !== null)
    return pending("rejected", invalidAllowance);
  if (purchase.kind === "payment")
    return {
      ...details,
      status: "payment",
      days: 0,
      reason: "Balance payments grant no additional deliveries.",
    };
  if ("days" in purchase) {
    if (input.kind === "unscheduled")
      return pending("review", "Choose a recipient and first Service Date.");
    if (allowance !== purchase.days) {
      return input.kind === "proposed"
        ? pending("rejected", `This purchase grants ${purchase.days} deliveries.`)
        : pending(
            "conflict",
            "Saved days conflict with the purchase. Review and save the schedule again.",
          );
    }
    if (input.kind === "proposed" && input.resolvesConflict && !input.confirmed)
      return pending(
        "rejected",
        "Review the change to the verified delivery allowance before saving.",
      );
    return { ...details, status: "confirmed", days: purchase.days, reason: null };
  }
  if (invalidAllowance !== null) return pending("review", invalidAllowance);
  if (allowance !== null) {
    return input.kind === "proposed" && requiresAllocation && !input.confirmed
      ? pending("rejected", MULTIPLE_UNITS)
      : { ...details, status: "confirmed", days: allowance, reason: null };
  }
  if (purchase.kind === "ambiguous")
    return pending("review", "Quantity outside the package rule. Confirm the purchased days.");
  if (requiresAllocation) return pending("review", MULTIPLE_UNITS);
  return pending(
    "review",
    input.kind === "unscheduled"
      ? "Recipient and entitlement unconfirmed"
      : "Delivery allowance unconfirmed",
  );
}
