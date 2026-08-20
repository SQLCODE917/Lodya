import { describe, expect, it } from "vitest";

import { validatePlanTemplate } from "./plan-template.js";
import {
  isServiceDate,
  isSubscriptionActive,
  selectTemplateDay,
  subscriptionRangesOverlap,
  type SubscriptionCandidate,
  validateServiceDate,
  validateSubscription,
} from "./subscription.js";

const ID = "66666666-6666-4666-8666-666666666666";
const CUSTOMER_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const TEMPLATE_ID = "44444444-4444-4444-8444-444444444444";

function candidate(overrides: Partial<SubscriptionCandidate> = {}): SubscriptionCandidate {
  return {
    id: ID,
    customerId: CUSTOMER_ID,
    planTemplateId: TEMPLATE_ID,
    startDate: "2024-02-28",
    endDate: "2024-03-02",
    ...overrides,
  };
}

function valid(overrides: Partial<SubscriptionCandidate> = {}) {
  const result = validateSubscription(candidate(overrides));
  expect(result.kind).toBe("valid");
  if (result.kind !== "valid") throw new Error("expected valid Subscription");
  return result.subscription;
}

describe("Service Dates and Subscriptions", () => {
  it.each([
    ["0001-01-01", true],
    ["9999-12-31", true],
    ["2024-02-29", true],
    ["1900-02-29", false],
    ["2000-02-29", true],
    ["2026-02-30", false],
    ["0000-01-01", false],
    ["2026-1-01", false],
    ["2026-01-01T00:00:00Z", false],
  ])("validates calendar date %s", (value, expected) => {
    expect(isServiceDate(value)).toBe(expected);
  });

  it("returns the canonical Service Date issue", () => {
    expect(validateServiceDate("2026-02-30")).toEqual({
      kind: "invalid",
      issues: [
        {
          path: "/service_date",
          code: "invalid_service_date",
          message: "Service Dates must be real calendar dates in YYYY-MM-DD format.",
        },
      ],
    });
  });

  it("validates fields and a reversed range in field order", () => {
    const result = validateSubscription(
      candidate({
        id: "bad",
        customerId: "bad",
        planTemplateId: "bad",
        startDate: "x",
        endDate: "y",
      }),
    );
    expect(result.kind).toBe("invalid");
    if (result.kind === "invalid") {
      expect(result.issues.map(({ path }) => path)).toEqual([
        "/id",
        "/customer_id",
        "/plan_template_id",
        "/start_date",
        "/end_date",
      ]);
    }
    expect(
      validateSubscription(candidate({ startDate: "2026-03-02", endDate: "2026-03-01" })),
    ).toEqual({
      kind: "invalid",
      issues: [expect.objectContaining({ path: "/end_date", code: "reversed_date_range" })],
    });
  });

  it("allows one-day ranges and treats both endpoints as active", () => {
    const oneDay = valid({ startDate: "2026-03-01", endDate: "2026-03-01" });
    expect(isSubscriptionActive(oneDay, "2026-03-01" as never)).toBe(true);
    const range = valid({ startDate: "2026-03-01", endDate: "2026-03-03" });
    expect(isSubscriptionActive(range, "2026-03-01" as never)).toBe(true);
    expect(isSubscriptionActive(range, "2026-03-03" as never)).toBe(true);
    expect(isSubscriptionActive(range, "2026-03-04" as never)).toBe(false);
    expect(Object.isFrozen(range)).toBe(true);
  });

  it.each([
    ["2026-03-01", "2026-03-03", true],
    ["2026-03-03", "2026-03-05", true],
    ["2026-02-28", "2026-03-06", true],
    ["2026-03-02", "2026-03-02", true],
    ["2026-03-04", "2026-03-05", false],
    ["2026-02-27", "2026-02-28", false],
  ])("detects inclusive range relation %s..%s", (startDate, endDate, expected) => {
    const left = valid({ startDate: "2026-03-01", endDate: "2026-03-03" });
    const right = valid({
      id: "77777777-7777-4777-8777-777777777777",
      startDate,
      endDate,
    });
    expect(subscriptionRangesOverlap(left, right)).toBe(expected);
  });

  it("selects repeating days by elapsed calendar days across leap, month, and year boundaries", () => {
    const rows = ["BREAKFAST", "LUNCH", "DINNER", "SNACK", "DRINK"].map((mealType) => ({
      mealType,
      requiredRecipeCount: 0,
      fixedRecipeIds: [],
    }));
    const template = validatePlanTemplate({
      id: TEMPLATE_ID,
      name: "Cycle",
      templateDays: [
        { mealRequirements: rows },
        { mealRequirements: rows },
        { mealRequirements: rows },
      ],
    });
    expect(template.kind).toBe("valid");
    if (template.kind !== "valid") return;
    expect(
      selectTemplateDay(template.planTemplate, "2024-02-28" as never, "2024-03-01" as never)
        .position,
    ).toBe(2);
    expect(
      selectTemplateDay(template.planTemplate, "2025-12-31" as never, "2026-01-01" as never)
        .position,
    ).toBe(1);
    expect(
      Object.isFrozen(
        selectTemplateDay(template.planTemplate, "2025-12-31" as never, "2026-01-01" as never),
      ),
    ).toBe(true);
  });
});
