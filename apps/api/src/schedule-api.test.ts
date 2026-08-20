import { createServer } from "node:http";
import type { AddressInfo } from "node:net";

import type { PlanTemplateJson, SubscriptionJson } from "@lodya/api-contracts";
import type { PlanTemplateUseCases, SubscriptionUseCases } from "@lodya/application";
import { afterEach, describe, expect, it } from "vitest";

import { type LodyaApiRuntime, startLodyaApi } from "./lodya-api.js";
import {
  planTemplateJsonToCandidate,
  planTemplateToJson,
  subscriptionJsonToCandidate,
  subscriptionToJson,
} from "./schedule-mapping.js";
import { createScheduleHttpHandler } from "./schedule-http.js";

const CUSTOMER_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const RECIPE_ID = "11111111-1111-4111-8111-111111111111";
const TEMPLATE_ID = "44444444-4444-4444-8444-444444444444";
const SUBSCRIPTION_ID = "66666666-6666-4666-8666-666666666666";
const runtimes: LodyaApiRuntime[] = [];

afterEach(async () => {
  await Promise.all(runtimes.splice(0).map((runtime) => runtime.close()));
});

async function start(): Promise<LodyaApiRuntime> {
  const runtime = await startLodyaApi({ databasePath: ":memory:", port: 0 });
  runtimes.push(runtime);
  return runtime;
}

function requirements(recipeId?: string) {
  return ["BREAKFAST", "LUNCH", "DINNER", "SNACK", "DRINK"].map((meal_type, index) => ({
    meal_type,
    required_recipe_count: index === 0 && recipeId !== undefined ? 1 : 0,
    fixed_recipe_ids: index === 0 && recipeId !== undefined ? [recipeId] : [],
  })) as PlanTemplateJson["template_days"][number]["meal_requirements"];
}

function template(id = TEMPLATE_ID, recipeId?: string): PlanTemplateJson {
  return {
    id,
    name: `Template ${id.slice(0, 8)}`,
    template_days: [{ meal_requirements: requirements(recipeId) }],
  };
}

function subscription(
  id = SUBSCRIPTION_ID,
  overrides: Partial<SubscriptionJson> = {},
): SubscriptionJson {
  return {
    id,
    customer_id: CUSTOMER_ID,
    plan_template_id: TEMPLATE_ID,
    start_date: "2026-03-01",
    end_date: "2026-03-03",
    ...overrides,
  };
}

async function request(origin: string, path: string, options: RequestInit = {}) {
  const requestOptions: RequestInit =
    options.body === undefined
      ? options
      : { ...options, headers: { "content-type": "application/json" } };
  const response = await fetch(`${origin}${path}`, requestOptions);
  return { status: response.status, body: await response.json() };
}

async function post(origin: string, path: string, body: unknown) {
  return request(origin, path, { method: "POST", body: JSON.stringify(body) });
}

async function put(origin: string, path: string, body: unknown) {
  return request(origin, path, { method: "PUT", body: JSON.stringify(body) });
}

async function prerequisites(origin: string, includeRecipe = false): Promise<void> {
  if (includeRecipe) {
    await post(origin, "/api/recipes", {
      id: RECIPE_ID,
      name: "Eggs",
      meal_types: ["BREAKFAST"],
      customer_constraint_tags: [],
      within_meal_tags: [],
      between_day_tags: [],
    });
  }
  await post(origin, "/api/customers", {
    id: CUSTOMER_ID,
    display_name: "Ada",
    constraints: [],
  });
}

describe("Schedule API", () => {
  it("maps both contract families to and from Domain candidates", async () => {
    const domain = await import("@lodya/domain");
    const templateResult = domain.validatePlanTemplate(planTemplateJsonToCandidate(template()));
    expect(templateResult.kind).toBe("valid");
    if (templateResult.kind === "valid") {
      expect(planTemplateToJson(templateResult.planTemplate)).toEqual(template());
    }
    const subscriptionResult = domain.validateSubscription(
      subscriptionJsonToCandidate(subscription()),
    );
    expect(subscriptionResult.kind).toBe("valid");
    if (subscriptionResult.kind === "valid") {
      expect(subscriptionToJson(subscriptionResult.subscription)).toEqual(subscription());
    }
  });

  it("creates, lists, updates, conflicts, and returns not-found for both resources", async () => {
    const runtime = await start();
    await prerequisites(runtime.origin);
    expect(await post(runtime.origin, "/api/plan-templates", template())).toEqual({
      status: 201,
      body: { plan_template: template() },
    });
    expect(await post(runtime.origin, "/api/plan-templates", template())).toMatchObject({
      status: 409,
      body: { error: { code: "PLAN_TEMPLATE_ID_CONFLICT" } },
    });
    const updatedTemplate = { ...template(), name: "Updated" };
    const { id: _templateId, ...templateBody } = updatedTemplate;
    expect(await put(runtime.origin, `/api/plan-templates/${TEMPLATE_ID}`, templateBody)).toEqual({
      status: 200,
      body: { plan_template: updatedTemplate },
    });
    expect(
      await put(
        runtime.origin,
        "/api/plan-templates/55555555-5555-4555-8555-555555555555",
        templateBody,
      ),
    ).toMatchObject({ status: 404, body: { error: { code: "PLAN_TEMPLATE_NOT_FOUND" } } });

    expect(await post(runtime.origin, "/api/subscriptions", subscription())).toEqual({
      status: 201,
      body: { subscription: subscription() },
    });
    expect(await post(runtime.origin, "/api/subscriptions", subscription())).toMatchObject({
      status: 409,
      body: { error: { code: "SUBSCRIPTION_ID_CONFLICT" } },
    });
    const updatedSubscription = { ...subscription(), end_date: "2026-03-04" };
    const { id: _subscriptionId, ...subscriptionBody } = updatedSubscription;
    expect(
      await put(runtime.origin, `/api/subscriptions/${SUBSCRIPTION_ID}`, subscriptionBody),
    ).toEqual({ status: 200, body: { subscription: updatedSubscription } });
    expect(
      await put(
        runtime.origin,
        "/api/subscriptions/77777777-7777-4777-8777-777777777777",
        subscriptionBody,
      ),
    ).toMatchObject({ status: 404, body: { error: { code: "SUBSCRIPTION_NOT_FOUND" } } });
    expect(await request(runtime.origin, "/api/plan-templates")).toEqual({
      status: 200,
      body: { plan_templates: [updatedTemplate] },
    });
    expect(await request(runtime.origin, "/api/subscriptions")).toEqual({
      status: 200,
      body: { subscriptions: [updatedSubscription] },
    });
  });

  it("distinguishes malformed transport and Domain failures", async () => {
    const runtime = await start();
    await expect(
      request(runtime.origin, "/api/plan-templates", { method: "POST", body: "{" }),
    ).resolves.toMatchObject({ status: 400, body: { error: { code: "INVALID_JSON" } } });
    expect(
      await post(runtime.origin, "/api/plan-templates", { ...template(), extra: true }),
    ).toMatchObject({
      status: 400,
      body: { error: { code: "INVALID_REQUEST", issues: [{ path: "/extra" }] } },
    });
    expect(
      await post(runtime.origin, "/api/plan-templates", { ...template(), name: "" }),
    ).toMatchObject({
      status: 422,
      body: { error: { code: "INVALID_PLAN_TEMPLATE" } },
    });
    expect(
      await post(runtime.origin, "/api/subscriptions", {
        ...subscription(),
        start_date: "2026-02-30",
      }),
    ).toMatchObject({
      status: 400,
      body: { error: { code: "INVALID_REQUEST" } },
    });
    expect(
      await post(runtime.origin, "/api/subscriptions", {
        ...subscription(),
        start_date: "2026-03-04",
      }),
    ).toMatchObject({
      status: 422,
      body: { error: { code: "INVALID_SUBSCRIPTION" } },
    });
    expect(
      await request(runtime.origin, "/api/plan-templates", { method: "DELETE" }),
    ).toMatchObject({
      status: 405,
      body: { error: { code: "METHOD_NOT_ALLOWED" } },
    });
    expect(await put(runtime.origin, "/api/subscriptions/bad", {})).toMatchObject({
      status: 400,
      body: { error: { code: "INVALID_REQUEST", issues: [{ path: "/id" }] } },
    });
  });

  it("maps missing references and incompatible Recipes", async () => {
    const runtime = await start();
    await prerequisites(runtime.origin, true);
    expect(
      await post(
        runtime.origin,
        "/api/plan-templates",
        template(TEMPLATE_ID, "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee"),
      ),
    ).toMatchObject({ status: 404, body: { error: { code: "RECIPE_NOT_FOUND" } } });
    const incompatible: PlanTemplateJson = {
      ...template(),
      template_days: [
        {
          meal_requirements: requirements().map((requirement, index) =>
            index === 1
              ? { ...requirement, required_recipe_count: 1, fixed_recipe_ids: [RECIPE_ID] }
              : requirement,
          ),
        },
      ],
    };
    expect(await post(runtime.origin, "/api/plan-templates", incompatible)).toMatchObject({
      status: 422,
      body: { error: { code: "INVALID_PLAN_TEMPLATE" } },
    });

    await post(runtime.origin, "/api/plan-templates", template());
    expect(
      await post(runtime.origin, "/api/subscriptions", {
        ...subscription(),
        customer_id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
      }),
    ).toMatchObject({ status: 404, body: { error: { code: "CUSTOMER_NOT_FOUND" } } });
    expect(
      await post(runtime.origin, "/api/subscriptions", {
        ...subscription(),
        plan_template_id: "55555555-5555-4555-8555-555555555555",
      }),
    ).toMatchObject({ status: 404, body: { error: { code: "PLAN_TEMPLATE_NOT_FOUND" } } });
  });

  it("accepts 20 simultaneous unique Plan Templates", async () => {
    const runtime = await start();
    const results = await Promise.all(
      Array.from({ length: 20 }, (_, index) =>
        post(
          runtime.origin,
          "/api/plan-templates",
          template(`${(index + 1).toString(16).padStart(8, "0")}-0000-4000-8000-000000000000`),
        ),
      ),
    );
    expect(results.map(({ status }) => status)).toEqual(Array.from({ length: 20 }, () => 201));
  });

  it("allows exactly one same-Customer overlapping Subscription race", async () => {
    const runtime = await start();
    await prerequisites(runtime.origin);
    await post(runtime.origin, "/api/plan-templates", template());
    const results = await Promise.all([
      post(runtime.origin, "/api/subscriptions", subscription()),
      post(
        runtime.origin,
        "/api/subscriptions",
        subscription("77777777-7777-4777-8777-777777777777"),
      ),
    ]);
    expect(results.map(({ status }) => status).sort()).toEqual([201, 409]);
    expect(results.find(({ status }) => status === 409)).toMatchObject({
      body: { error: { code: "SUBSCRIPTION_DATE_CONFLICT" } },
    });
  });

  it("does not expose Active Subscriptions through HTTP", async () => {
    const runtime = await start();
    expect(await request(runtime.origin, "/api/active-subscriptions")).toEqual({
      status: 404,
      body: {
        error: {
          code: "ROUTE_NOT_FOUND",
          message: "The requested local route was not found.",
          issues: [],
        },
      },
    });
  });

  it("sanitizes unexpected Plan Template and Subscription failures", async () => {
    const failure = async () => {
      throw new Error("secret schedule storage detail");
    };
    const planTemplates: PlanTemplateUseCases = {
      listPlanTemplates: failure,
      createPlanTemplate: failure,
      updatePlanTemplate: failure,
    };
    const subscriptions: SubscriptionUseCases = {
      listSubscriptions: failure,
      createSubscription: failure,
      updateSubscription: failure,
    };
    const server = createServer(createScheduleHttpHandler(planTemplates, subscriptions));
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const { port } = server.address() as AddressInfo;
    try {
      for (const path of ["/api/plan-templates", "/api/subscriptions"]) {
        const result = await request(`http://127.0.0.1:${port}`, path);
        expect(result).toEqual({
          status: 500,
          body: {
            error: {
              code: "INTERNAL_ERROR",
              message: "The Schedule request could not be completed.",
              issues: [],
            },
          },
        });
        expect(JSON.stringify(result)).not.toContain("secret schedule storage detail");
      }
    } finally {
      await new Promise<void>((resolve, reject) =>
        server.close((error) => (error === undefined ? resolve() : reject(error))),
      );
    }
  });
});
