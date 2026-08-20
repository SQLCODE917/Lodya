import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

const FIXTURE_URL = new URL(
  "../fixtures/plan-templates-subscriptions-contract-v1.json",
  import.meta.url,
);

async function readFixture() {
  return JSON.parse(await readFile(FIXTURE_URL, "utf8"));
}

async function requestJson(origin, path, options = {}) {
  const response = await fetch(`${origin}${path}`, {
    method: options.method ?? "GET",
    headers: options.body === undefined ? undefined : { "content-type": "application/json" },
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
  assert.match(response.headers.get("content-type") ?? "", /^application\/json\b/);
  return { status: response.status, body: await response.json() };
}

function recipeJsonToCandidate(recipe) {
  return {
    id: recipe.id,
    name: recipe.name,
    mealTypes: recipe.meal_types,
    customerConstraintTags: recipe.customer_constraint_tags,
    withinMealTags: recipe.within_meal_tags,
    betweenDayTags: recipe.between_day_tags,
  };
}

function customerJsonToCandidate(customer) {
  return {
    id: customer.id,
    displayName: customer.display_name,
    constraints: customer.constraints.map(({ constraint_tag }) => ({
      constraintTag: constraint_tag,
    })),
  };
}

function planTemplateJsonToCandidate(planTemplate) {
  return {
    id: planTemplate.id,
    name: planTemplate.name,
    templateDays: planTemplate.template_days.map((day) => ({
      mealRequirements: day.meal_requirements.map((requirement) => ({
        mealType: requirement.meal_type,
        requiredRecipeCount: requirement.required_recipe_count,
        fixedRecipeIds: requirement.fixed_recipe_ids,
      })),
    })),
  };
}

function subscriptionJsonToCandidate(subscription) {
  return {
    id: subscription.id,
    customerId: subscription.customer_id,
    planTemplateId: subscription.plan_template_id,
    startDate: subscription.start_date,
    endDate: subscription.end_date,
  };
}

function mutable(value) {
  const { id: _id, ...body } = value;
  return body;
}

test("the public Domain owns Service Dates, Template repetition, and inclusive ranges", async () => {
  const domain = await import("@lodya/domain");
  assert.equal(typeof domain.validatePlanTemplate, "function");
  assert.equal(typeof domain.validateSubscription, "function");
  assert.equal(typeof domain.validateServiceDate, "function");
  assert.equal(typeof domain.selectTemplateDay, "function");
  assert.equal(typeof domain.isSubscriptionActive, "function");
  assert.equal(typeof domain.subscriptionRangesOverlap, "function");
  assert.equal(typeof domain.validatePlanTemplateRecipeCompatibility, "function");

  const fixture = await readFixture();
  const templateResult = domain.validatePlanTemplate(
    planTemplateJsonToCandidate(fixture.plan_templates[0]),
  );
  assert.equal(templateResult.kind, "valid");
  const subscriptionResult = domain.validateSubscription(
    subscriptionJsonToCandidate(fixture.subscriptions[0]),
  );
  assert.equal(subscriptionResult.kind, "valid");
  const serviceDateResult = domain.validateServiceDate("2026-03-02");
  assert.deepEqual(serviceDateResult, { kind: "valid", serviceDate: "2026-03-02" });

  const recipes = fixture.recipes.map((recipe) => {
    const result = domain.validateRecipe(recipeJsonToCandidate(recipe));
    assert.equal(result.kind, "valid");
    return result.recipe;
  });
  assert.deepEqual(
    domain.validatePlanTemplateRecipeCompatibility(templateResult.planTemplate, recipes),
    { kind: "valid" },
  );
  assert.equal(
    domain.isSubscriptionActive(subscriptionResult.subscription, serviceDateResult.serviceDate),
    true,
  );
  assert.deepEqual(
    domain.selectTemplateDay(
      templateResult.planTemplate,
      subscriptionResult.subscription.startDate,
      serviceDateResult.serviceDate,
    ),
    {
      position: 1,
      templateDay: templateResult.planTemplate.templateDays[1],
    },
  );

  const touching = domain.validateSubscription(
    subscriptionJsonToCandidate(fixture.overlapping_subscription),
  );
  assert.equal(touching.kind, "valid");
  assert.equal(
    domain.subscriptionRangesOverlap(subscriptionResult.subscription, touching.subscription),
    true,
  );
  const adjacent = domain.validateSubscription({
    ...subscriptionJsonToCandidate(fixture.overlapping_subscription),
    startDate: "2026-03-04",
  });
  assert.equal(adjacent.kind, "valid");
  assert.equal(
    domain.subscriptionRangesOverlap(subscriptionResult.subscription, adjacent.subscription),
    false,
  );
  assert.deepEqual(domain.validateServiceDate("2026-02-30"), {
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

test("the Active Subscription query returns ordered canonical planning entries", async () => {
  const application = await import("@lodya/application");
  const domain = await import("@lodya/domain");
  assert.equal(typeof application.createActiveSubscriptionQuery, "function");

  const fixture = await readFixture();
  const customers = fixture.customers.map((customer) => {
    const result = domain.validateCustomer(customerJsonToCandidate(customer));
    assert.equal(result.kind, "valid");
    return result.customer;
  });
  const templates = fixture.plan_templates.map((template) => {
    const result = domain.validatePlanTemplate(planTemplateJsonToCandidate(template));
    assert.equal(result.kind, "valid");
    return result.planTemplate;
  });
  const subscriptions = fixture.subscriptions.map((subscription) => {
    const result = domain.validateSubscription(subscriptionJsonToCandidate(subscription));
    assert.equal(result.kind, "valid");
    return result.subscription;
  });

  const subscriptionRepository = repository(subscriptions, {
    findActive: async () => [subscriptions[1], subscriptions[0]],
    findOverlapping: async () => null,
  });
  const customerRepository = repository(customers);
  const planTemplateRepository = repository(templates);
  const query = application.createActiveSubscriptionQuery(
    subscriptionRepository,
    customerRepository,
    planTemplateRepository,
  );

  assert.deepEqual(await query.loadActiveSubscriptions({ serviceDate: "2026-03-02" }), {
    kind: "success",
    entries: [
      {
        subscription: subscriptions[0],
        customer: customers[0],
        templateDayPosition: 1,
        templateDay: templates[0].templateDays[1],
      },
      {
        subscription: subscriptions[1],
        customer: customers[1],
        templateDayPosition: 0,
        templateDay: templates[1].templateDays[0],
      },
    ],
  });
  assert.deepEqual(await query.loadActiveSubscriptions({ serviceDate: "2026-02-30" }), {
    kind: "validation",
    issues: [
      {
        path: "/service_date",
        code: "invalid_service_date",
        message: "Service Dates must be real calendar dates in YYYY-MM-DD format.",
      },
    ],
  });

  const missingTemplateQuery = application.createActiveSubscriptionQuery(
    repository([subscriptions[0]], {
      findActive: async () => [subscriptions[0]],
      findOverlapping: async () => null,
    }),
    customerRepository,
    repository([]),
  );
  assert.deepEqual(
    await missingTemplateQuery.loadActiveSubscriptions({ serviceDate: "2026-03-02" }),
    { kind: "plan_template_not_found", planTemplateId: subscriptions[0].planTemplateId },
  );
});

test("the public Schedule API persists both aggregates and preserves prior resources", async (t) => {
  const api = await import("@lodya/api");
  assert.equal(typeof api.startLodyaApi, "function");
  assert.equal(typeof api.startRecipeApi, "function");

  const fixture = await readFixture();
  const directory = await mkdtemp(join(tmpdir(), "lodya-schedule-contract-"));
  const databasePath = join(directory, "lodya.sqlite");
  let runtime;
  t.after(async () => {
    if (runtime !== undefined) await runtime.close();
    await rm(directory, { recursive: true, force: true });
  });

  runtime = await api.startLodyaApi({ databasePath, port: 0 });
  assert.deepEqual(await requestJson(runtime.origin, "/api/plan-templates"), {
    status: 200,
    body: { plan_templates: [] },
  });
  assert.deepEqual(await requestJson(runtime.origin, "/api/subscriptions"), {
    status: 200,
    body: { subscriptions: [] },
  });

  for (const recipe of fixture.recipes) {
    assert.deepEqual(
      await requestJson(runtime.origin, "/api/recipes", { method: "POST", body: recipe }),
      { status: 201, body: { recipe } },
    );
  }
  for (const customer of fixture.customers) {
    assert.deepEqual(
      await requestJson(runtime.origin, "/api/customers", { method: "POST", body: customer }),
      { status: 201, body: { customer } },
    );
  }

  const missingRecipeTemplate = structuredClone(fixture.plan_templates[0]);
  missingRecipeTemplate.id = "99999999-9999-4999-8999-999999999999";
  missingRecipeTemplate.template_days[0].meal_requirements[0].fixed_recipe_ids = [
    fixture.missing_recipe_id,
  ];
  assert.deepEqual(
    await requestJson(runtime.origin, "/api/plan-templates", {
      method: "POST",
      body: missingRecipeTemplate,
    }),
    {
      status: 404,
      body: {
        error: {
          code: "RECIPE_NOT_FOUND",
          message: `Recipe "${fixture.missing_recipe_id}" was not found.`,
          issues: [],
        },
      },
    },
  );
  assert.deepEqual(
    await requestJson(runtime.origin, "/api/plan-templates", {
      method: "POST",
      body: fixture.incompatible_plan_template,
    }),
    { status: 422, body: fixture.expected_incompatible_recipe_error },
  );

  for (const planTemplate of fixture.plan_templates) {
    assert.deepEqual(
      await requestJson(runtime.origin, "/api/plan-templates", {
        method: "POST",
        body: planTemplate,
      }),
      { status: 201, body: { plan_template: planTemplate } },
    );
  }
  assert.deepEqual(
    await requestJson(runtime.origin, "/api/plan-templates", {
      method: "POST",
      body: fixture.plan_templates[0],
    }),
    {
      status: 409,
      body: {
        error: {
          code: "PLAN_TEMPLATE_ID_CONFLICT",
          message: `A Plan Template with identifier "${fixture.plan_templates[0].id}" already exists.`,
          issues: [],
        },
      },
    },
  );
  assert.deepEqual(
    await requestJson(runtime.origin, `/api/plan-templates/${fixture.missing_plan_template_id}`, {
      method: "PUT",
      body: mutable(fixture.updated_plan_template),
    }),
    {
      status: 404,
      body: {
        error: {
          code: "PLAN_TEMPLATE_NOT_FOUND",
          message: `Plan Template "${fixture.missing_plan_template_id}" was not found.`,
          issues: [],
        },
      },
    },
  );
  assert.deepEqual(
    await requestJson(runtime.origin, `/api/plan-templates/${fixture.updated_plan_template.id}`, {
      method: "PUT",
      body: mutable(fixture.updated_plan_template),
    }),
    { status: 200, body: { plan_template: fixture.updated_plan_template } },
  );

  assert.deepEqual(
    await requestJson(runtime.origin, "/api/subscriptions", {
      method: "POST",
      body: { ...fixture.subscriptions[0], start_date: "2026-02-30" },
    }),
    { status: 400, body: fixture.expected_invalid_date_error },
  );
  assert.deepEqual(
    await requestJson(runtime.origin, "/api/subscriptions", {
      method: "POST",
      body: {
        ...fixture.subscriptions[0],
        id: "99999999-9999-4999-8999-999999999999",
        plan_template_id: fixture.missing_plan_template_id,
      },
    }),
    {
      status: 404,
      body: {
        error: {
          code: "PLAN_TEMPLATE_NOT_FOUND",
          message: `Plan Template "${fixture.missing_plan_template_id}" was not found.`,
          issues: [],
        },
      },
    },
  );

  assert.deepEqual(
    await requestJson(runtime.origin, "/api/subscriptions", {
      method: "POST",
      body: fixture.subscriptions[0],
    }),
    { status: 201, body: { subscription: fixture.subscriptions[0] } },
  );
  assert.deepEqual(
    await requestJson(runtime.origin, "/api/subscriptions", {
      method: "POST",
      body: fixture.subscriptions[0],
    }),
    {
      status: 409,
      body: {
        error: {
          code: "SUBSCRIPTION_ID_CONFLICT",
          message: `A Subscription with identifier "${fixture.subscriptions[0].id}" already exists.`,
          issues: [],
        },
      },
    },
  );
  assert.deepEqual(
    await requestJson(runtime.origin, "/api/subscriptions", {
      method: "POST",
      body: fixture.overlapping_subscription,
    }),
    { status: 409, body: fixture.expected_overlap_error },
  );
  assert.deepEqual(
    await requestJson(runtime.origin, "/api/subscriptions", {
      method: "POST",
      body: fixture.subscriptions[1],
    }),
    { status: 201, body: { subscription: fixture.subscriptions[1] } },
  );
  assert.deepEqual(
    await requestJson(runtime.origin, `/api/subscriptions/${fixture.missing_subscription_id}`, {
      method: "PUT",
      body: mutable(fixture.updated_subscription),
    }),
    {
      status: 404,
      body: {
        error: {
          code: "SUBSCRIPTION_NOT_FOUND",
          message: `Subscription "${fixture.missing_subscription_id}" was not found.`,
          issues: [],
        },
      },
    },
  );
  assert.deepEqual(
    await requestJson(runtime.origin, `/api/subscriptions/${fixture.updated_subscription.id}`, {
      method: "PUT",
      body: mutable(fixture.updated_subscription),
    }),
    { status: 200, body: { subscription: fixture.updated_subscription } },
  );
  assert.deepEqual(await requestJson(runtime.origin, "/api/active-subscriptions"), {
    status: 404,
    body: {
      error: {
        code: "ROUTE_NOT_FOUND",
        message: "The requested local route was not found.",
        issues: [],
      },
    },
  });

  const expectedTemplates = [fixture.plan_templates[1], fixture.updated_plan_template];
  const expectedSubscriptions = [fixture.updated_subscription, fixture.subscriptions[1]];
  assert.deepEqual(await requestJson(runtime.origin, "/api/plan-templates"), {
    status: 200,
    body: { plan_templates: expectedTemplates },
  });
  assert.deepEqual(await requestJson(runtime.origin, "/api/subscriptions"), {
    status: 200,
    body: { subscriptions: expectedSubscriptions },
  });

  await runtime.close();
  runtime = undefined;
  runtime = await api.startLodyaApi({ databasePath, port: 0 });
  assert.deepEqual(await requestJson(runtime.origin, "/api/plan-templates"), {
    status: 200,
    body: { plan_templates: expectedTemplates },
  });
  assert.deepEqual(await requestJson(runtime.origin, "/api/subscriptions"), {
    status: 200,
    body: { subscriptions: expectedSubscriptions },
  });
  assert.deepEqual(await requestJson(runtime.origin, "/api/recipes"), {
    status: 200,
    body: { recipes: fixture.recipes },
  });
  assert.deepEqual(await requestJson(runtime.origin, "/api/customers"), {
    status: 200,
    body: { customers: [fixture.customers[1], fixture.customers[0]] },
  });
});

function repository(values, overrides = {}) {
  const records = new Map(values.map((value) => [value.id, value]));
  return {
    list: async () => [...records.values()],
    find: async (id) => records.get(id) ?? null,
    insert: async () => ({ kind: "inserted" }),
    replace: async () => ({ kind: "replaced" }),
    ...overrides,
  };
}
