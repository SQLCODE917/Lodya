import { expect, it } from "vitest";
import { resolvePurchasedDays, isPackageRule } from "./purchased-days.js";

it("recognizes only verified package units and leaves conflicting quantities open", () => {
  const fixed = { kind: "fixed", days: 30 } as const;
  const short = { kind: "quantity", min: 3, max: 10 } as const;
  const longer = { kind: "quantity", min: 11, max: 20 } as const;
  expect(resolvePurchasedDays(fixed, 1)).toEqual({ kind: "fixed", days: 30 });
  expect(resolvePurchasedDays(fixed, 2)).toEqual({ kind: "ambiguous" });
  for (const rule of [short, longer]) {
    for (const quantity of [rule.min, rule.max])
      expect(resolvePurchasedDays(rule, quantity)).toEqual({ kind: "quantity", days: quantity });
    for (const quantity of [1, rule.min - 1, rule.max + 1])
      expect(resolvePurchasedDays(rule, quantity)).toEqual({ kind: "ambiguous" });
  }
  expect(resolvePurchasedDays(short, 7)).toEqual({ kind: "quantity", days: 7 });
  const review = { kind: "review", min: 3, max: 10 } as const;
  expect(isPackageRule(review)).toBe(true);
  expect(resolvePurchasedDays(review, 7)).toEqual({ kind: "unknown" });
  expect(resolvePurchasedDays(review, 1)).toEqual({ kind: "ambiguous" });
  expect(resolvePurchasedDays(undefined, 30)).toEqual({ kind: "unknown" });
  expect(resolvePurchasedDays({ kind: "payment" }, 1)).toEqual({ kind: "payment" });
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
