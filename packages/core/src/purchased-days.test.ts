import { expect, it } from "vitest";
import { schedulePurchaseEvidence, isPackageRule, type PackageRule } from "./purchased-days.js";

function purchaseFor(rule: PackageRule | undefined, quantity: number) {
  return schedulePurchaseEvidence(
    "squarespace",
    "TEST",
    quantity,
    new Map(rule ? [["TEST", rule]] : []),
  ).purchase;
}

it("recognizes only verified package units and leaves conflicting quantities open", () => {
  const fixed = { kind: "fixed", days: 30 } as const;
  const short = { kind: "quantity", min: 3, max: 10 } as const;
  const longer = { kind: "quantity", min: 11, max: 20 } as const;
  expect(purchaseFor(fixed, 1)).toEqual({ kind: "fixed", days: 30 });
  expect(purchaseFor(fixed, 2)).toEqual({ kind: "ambiguous" });
  for (const rule of [short, longer]) {
    for (const quantity of [rule.min, rule.max])
      expect(purchaseFor(rule, quantity)).toEqual({ kind: "quantity", days: quantity });
    for (const quantity of [1, rule.min - 1, rule.max + 1])
      expect(purchaseFor(rule, quantity)).toEqual({ kind: "ambiguous" });
  }
  expect(purchaseFor(short, 7)).toEqual({ kind: "quantity", days: 7 });
  const review = { kind: "review", min: 3, max: 10 } as const;
  expect(isPackageRule(review)).toBe(true);
  expect(purchaseFor(review, 7)).toEqual({ kind: "unknown" });
  expect(purchaseFor(review, 1)).toEqual({ kind: "ambiguous" });
  expect(purchaseFor(undefined, 30)).toEqual({ kind: "unknown" });
  expect(purchaseFor({ kind: "payment" }, 1)).toEqual({ kind: "payment" });
});

it("rejects invalid package definitions", () => {
  for (const rule of [
    null,
    {},
    { kind: "quantity", min: 10, max: 2 },
    { kind: "quantity", min: 0, max: 3 },
    { kind: "fixed", days: 41 },
    { kind: "fixed", days: 1.5 },
    { kind: "payment", days: 0 },
    { kind: "other" },
  ])
    expect(isPackageRule(rule)).toBe(false);
});
