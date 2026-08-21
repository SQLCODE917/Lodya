import type {
  CustomerJson,
  PlanTemplateJson,
  RecipeJson,
  SubscriptionJson,
} from "@lodya/api-contracts";
import { describe, expect, it, vi } from "vitest";

import {
  createScheduleApiClient,
  ScheduleApiClientError,
  ScheduleApiResponseError,
} from "./schedule-api-client.js";

const TEMPLATE: PlanTemplateJson = {
  id: "44444444-4444-4444-8444-444444444444",
  name: "Standard",
  template_days: [
    {
      meal_requirements: ["BREAKFAST", "LUNCH", "DINNER", "SNACK", "DRINK"].map((meal_type) => ({
        meal_type,
        required_recipe_count: 0,
        fixed_recipe_ids: [],
      })) as PlanTemplateJson["template_days"][number]["meal_requirements"],
    },
  ],
};
const SUBSCRIPTION: SubscriptionJson = {
  id: "66666666-6666-4666-8666-666666666666",
  customer_id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  plan_template_id: TEMPLATE.id,
  start_date: "2026-03-01",
  end_date: "2026-03-03",
};
const RECIPE: RecipeJson = {
  id: "11111111-1111-4111-8111-111111111111",
  name: "Eggs",
  meal_types: ["BREAKFAST"],
  customer_constraint_tags: [],
  within_meal_tags: [],
  between_day_tags: [],
};
const CUSTOMER: CustomerJson = {
  id: SUBSCRIPTION.customer_id,
  display_name: "Ada",
  constraints: [],
};

describe("Schedule API client", () => {
  it("parses every list response through API Contracts", async () => {
    const fetchValue = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(jsonResponse({ plan_templates: [TEMPLATE] }))
      .mockResolvedValueOnce(jsonResponse({ subscriptions: [SUBSCRIPTION] }))
      .mockResolvedValueOnce(jsonResponse({ recipes: [RECIPE] }))
      .mockResolvedValueOnce(jsonResponse({ customers: [CUSTOMER] }));
    const client = createScheduleApiClient(fetchValue, "http://local/");
    await expect(client.listPlanTemplates()).resolves.toEqual([TEMPLATE]);
    await expect(client.listSubscriptions()).resolves.toEqual([SUBSCRIPTION]);
    await expect(client.listRecipes()).resolves.toEqual([RECIPE]);
    await expect(client.listCustomers()).resolves.toEqual([CUSTOMER]);
    expect(fetchValue.mock.calls.map(([url]) => url)).toEqual([
      "http://local/api/plan-templates",
      "http://local/api/subscriptions",
      "http://local/api/recipes",
      "http://local/api/customers",
    ]);
  });

  it("sends create/update bodies and parses both mutation families", async () => {
    const fetchValue = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(jsonResponse({ plan_template: TEMPLATE }, 201))
      .mockResolvedValueOnce(jsonResponse({ plan_template: TEMPLATE }))
      .mockResolvedValueOnce(jsonResponse({ subscription: SUBSCRIPTION }, 201))
      .mockResolvedValueOnce(jsonResponse({ subscription: SUBSCRIPTION }));
    const client = createScheduleApiClient(fetchValue);
    await expect(client.createPlanTemplate(TEMPLATE)).resolves.toMatchObject({ kind: "success" });
    const { id: _templateId, ...templateUpdate } = TEMPLATE;
    await expect(client.updatePlanTemplate(TEMPLATE.id, templateUpdate)).resolves.toMatchObject({
      kind: "success",
    });
    await expect(client.createSubscription(SUBSCRIPTION)).resolves.toMatchObject({
      kind: "success",
    });
    const { id: _subscriptionId, ...subscriptionUpdate } = SUBSCRIPTION;
    await expect(
      client.updateSubscription(SUBSCRIPTION.id, subscriptionUpdate),
    ).resolves.toMatchObject({ kind: "success" });
    expect(fetchValue.mock.calls.map(([, options]) => options?.method)).toEqual([
      "POST",
      "PUT",
      "POST",
      "PUT",
    ]);
    expect(fetchValue.mock.calls[1]?.[0]).toBe(`/api/plan-templates/${TEMPLATE.id}`);
    expect(fetchValue.mock.calls[3]?.[0]).toBe(`/api/subscriptions/${SUBSCRIPTION.id}`);
    expect(fetchValue.mock.calls[0]?.[0]).toBe("/api/plan-templates");
    expect(fetchValue.mock.calls[2]?.[0]).toBe("/api/subscriptions");
  });

  it("returns parsed write errors and throws parsed list errors", async () => {
    const error = { error: { code: "CONFLICT", message: "Conflict", issues: [] } };
    const fetchValue = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(jsonResponse(error, 409))
      .mockResolvedValueOnce(jsonResponse(error, 500));
    const client = createScheduleApiClient(fetchValue);
    await expect(client.createPlanTemplate(TEMPLATE)).resolves.toEqual({
      kind: "error",
      error: error.error,
    });
    await expect(client.listSubscriptions()).rejects.toEqual(
      new ScheduleApiResponseError(error.error),
    );
  });

  it.each([
    ["malformed list", jsonResponse({ plan_templates: [{ ...TEMPLATE, id: "bad" }] }), "list"],
    ["malformed mutation", jsonResponse({ plan_template: { id: "bad" } }), "write"],
    ["malformed error", jsonResponse({ error: "bad" }, 500), "list"],
    ["non-JSON", new Response("bad", { status: 200 }), "list"],
  ])("rejects %s API responses", async (_label, response, operation) => {
    const client = createScheduleApiClient(vi.fn<typeof fetch>().mockResolvedValue(response));
    const promise =
      operation === "write" ? client.createPlanTemplate(TEMPLATE) : client.listPlanTemplates();
    await expect(promise).rejects.toBeInstanceOf(ScheduleApiClientError);
  });
});

function jsonResponse(value: unknown, status = 200): Response {
  return new Response(JSON.stringify(value), {
    status,
    headers: { "content-type": "application/json" },
  });
}
