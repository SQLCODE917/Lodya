import { describe, expect, it } from "vitest";

import {
  type PlanTemplateJson,
  parseCreatePlanTemplateRequest,
  parseCreateSubscriptionRequest,
  parsePlanTemplateListResponse,
  parsePlanTemplateMutationResponse,
  parseSubscriptionListResponse,
  parseSubscriptionMutationResponse,
  parseUpdatePlanTemplateRequest,
  parseUpdateSubscriptionRequest,
  type SubscriptionJson,
} from "./schedule-contract.js";

const TEMPLATE: PlanTemplateJson = {
  id: "44444444-4444-4444-8444-444444444444",
  name: "Standard",
  template_days: [
    {
      meal_requirements: [
        { meal_type: "BREAKFAST", required_recipe_count: 0, fixed_recipe_ids: [] },
        { meal_type: "LUNCH", required_recipe_count: 0, fixed_recipe_ids: [] },
        { meal_type: "DINNER", required_recipe_count: 0, fixed_recipe_ids: [] },
        { meal_type: "SNACK", required_recipe_count: 0, fixed_recipe_ids: [] },
        { meal_type: "DRINK", required_recipe_count: 0, fixed_recipe_ids: [] },
      ],
    },
  ],
};

const SUBSCRIPTION: SubscriptionJson = {
  id: "66666666-6666-4666-8666-666666666666",
  customer_id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  plan_template_id: TEMPLATE.id,
  start_date: "2024-02-29",
  end_date: "2024-03-01",
};

describe("Schedule API contracts", () => {
  it("parses create and identifier-free update contracts", () => {
    expect(parseCreatePlanTemplateRequest(TEMPLATE)).toEqual({ kind: "valid", value: TEMPLATE });
    const { id: _templateId, ...templateUpdate } = TEMPLATE;
    expect(parseUpdatePlanTemplateRequest(templateUpdate)).toEqual({
      kind: "valid",
      value: templateUpdate,
    });
    expect(parseCreateSubscriptionRequest(SUBSCRIPTION)).toEqual({
      kind: "valid",
      value: SUBSCRIPTION,
    });
    const { id: _subscriptionId, ...subscriptionUpdate } = SUBSCRIPTION;
    expect(parseUpdateSubscriptionRequest(subscriptionUpdate)).toEqual({
      kind: "valid",
      value: subscriptionUpdate,
    });
  });

  it("rejects missing and sorted extra fields", () => {
    expect(parseCreatePlanTemplateRequest({ name: "x", zebra: true, account: true })).toEqual({
      kind: "invalid",
      issues: [
        { path: "/id", code: "missing_field", message: 'Field "id" is required.' },
        {
          path: "/template_days",
          code: "missing_field",
          message: 'Field "template_days" is required.',
        },
        { path: "/account", code: "unknown_field", message: 'Field "account" is not allowed.' },
        { path: "/zebra", code: "unknown_field", message: 'Field "zebra" is not allowed.' },
      ],
    });
  });

  it("rejects malformed nested fields, UUIDs, counts, and Meal Types", () => {
    const malformed = structuredClone(TEMPLATE) as unknown as Record<string, unknown>;
    malformed.id = "bad";
    malformed.template_days = [
      null,
      { meal_requirements: {} },
      {
        meal_requirements: [
          {
            meal_type: "BRUNCH",
            required_recipe_count: 1.5,
            fixed_recipe_ids: ["bad"],
            note: true,
          },
        ],
      },
    ];
    const result = parseCreatePlanTemplateRequest(malformed);
    expect(result.kind).toBe("invalid");
    if (result.kind === "invalid") {
      expect(result.issues.map(({ path }) => path)).toEqual([
        "/id",
        "/template_days/0",
        "/template_days/1/meal_requirements",
        "/template_days/2/meal_requirements/0/note",
      ]);
    }

    const typed = structuredClone(TEMPLATE) as unknown as {
      template_days: { meal_requirements: Record<string, unknown>[] }[];
    };
    const firstDay = typed.template_days[0];
    if (firstDay === undefined) throw new Error("missing fixture Template Day");
    firstDay.meal_requirements[0] = {
      meal_type: "BRUNCH",
      required_recipe_count: 1.5,
      fixed_recipe_ids: ["bad"],
    };
    expect(parseCreatePlanTemplateRequest(typed)).toMatchObject({
      kind: "invalid",
      issues: [
        { path: "/template_days/0/meal_requirements/0/meal_type", code: "invalid_value" },
        {
          path: "/template_days/0/meal_requirements/0/required_recipe_count",
          code: "invalid_type",
        },
        {
          path: "/template_days/0/meal_requirements/0/fixed_recipe_ids/0",
          code: "invalid_format",
        },
      ],
    });
  });

  it.each(["2023-02-29", "0000-01-01", "2026-13-01", "2026-01-32", "2026-1-01"])(
    "rejects impossible or noncanonical date %s",
    (startDate) => {
      expect(
        parseCreateSubscriptionRequest({ ...SUBSCRIPTION, start_date: startDate }),
      ).toMatchObject({
        kind: "invalid",
        issues: [{ path: "/start_date", code: "invalid_format" }],
      });
    },
  );

  it("rejects malformed Subscription references and extra update identifiers", () => {
    expect(
      parseCreateSubscriptionRequest({
        ...SUBSCRIPTION,
        customer_id: "bad",
        plan_template_id: 3,
      }),
    ).toMatchObject({
      kind: "invalid",
      issues: [
        { path: "/customer_id", code: "invalid_format" },
        { path: "/plan_template_id", code: "invalid_type" },
      ],
    });
    expect(parseUpdateSubscriptionRequest(SUBSCRIPTION)).toMatchObject({
      kind: "invalid",
      issues: [{ path: "/id", code: "unknown_field" }],
    });
  });

  it("parses response envelopes and prefixes malformed response paths", () => {
    expect(parsePlanTemplateListResponse({ plan_templates: [TEMPLATE] })).toEqual({
      kind: "valid",
      value: { plan_templates: [TEMPLATE] },
    });
    expect(parsePlanTemplateMutationResponse({ plan_template: TEMPLATE })).toMatchObject({
      kind: "valid",
    });
    expect(parseSubscriptionListResponse({ subscriptions: [SUBSCRIPTION] })).toEqual({
      kind: "valid",
      value: { subscriptions: [SUBSCRIPTION] },
    });
    expect(parseSubscriptionMutationResponse({ subscription: SUBSCRIPTION })).toMatchObject({
      kind: "valid",
    });
    expect(
      parsePlanTemplateListResponse({ plan_templates: [{ ...TEMPLATE, id: "bad" }] }),
    ).toMatchObject({
      kind: "invalid",
      issues: [{ path: "/plan_templates/0/id" }],
    });
    expect(parseSubscriptionMutationResponse({ subscription: [] })).toMatchObject({
      kind: "invalid",
    });
  });
});
