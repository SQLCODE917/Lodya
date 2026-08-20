import assert from "node:assert/strict";
import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const FIXTURE_URL = new URL(
  "../fixtures/coordinated-kitchen-day-planning-contract-v1.json",
  import.meta.url,
);
const REPOSITORY_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../../..");

async function readFixture() {
  return JSON.parse(await readFile(FIXTURE_URL, "utf8"));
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

function customerMenuJsonToCandidate(customerMenu) {
  return {
    serviceDate: customerMenu.service_date,
    subscriptionId: customerMenu.subscription_id,
    customerId: customerMenu.customer_id,
    plannedMeals: customerMenu.planned_meals.map((meal) => ({
      mealType: meal.meal_type,
      recipeIds: meal.recipe_ids,
    })),
  };
}

function kitchenDayPlanJsonToCandidate(plan) {
  return {
    serviceDate: plan.service_date,
    customerMenus: plan.customer_menus.map(customerMenuJsonToCandidate),
  };
}

function validated(result, key) {
  assert.equal(result.kind, "valid");
  return result[key];
}

function freezeInputs(domain, fixture) {
  return {
    recipes: fixture.recipes.map((recipe) =>
      validated(domain.validateRecipe(recipeJsonToCandidate(recipe)), "recipe"),
    ),
    customers: fixture.customers.map((customer) =>
      validated(domain.validateCustomer(customerJsonToCandidate(customer)), "customer"),
    ),
    planTemplates: fixture.plan_templates.map((planTemplate) =>
      validated(
        domain.validatePlanTemplate(planTemplateJsonToCandidate(planTemplate)),
        "planTemplate",
      ),
    ),
    subscriptions: fixture.subscriptions.map((subscription) =>
      validated(
        domain.validateSubscription(subscriptionJsonToCandidate(subscription)),
        "subscription",
      ),
    ),
  };
}

function makeEntry(inputs, index, overrides = {}) {
  return {
    subscription: inputs.subscriptions[index],
    customer: inputs.customers[index],
    templateDayPosition: 0,
    templateDay: inputs.planTemplates[0].templateDays[0],
    priorCustomerMenu: null,
    ...overrides,
  };
}

function requireValidScope(domain, candidate) {
  const result = domain.validatePlanningScope(candidate);
  assert.equal(result.kind, "valid", JSON.stringify(result));
  return result.planningScope;
}

function assertDeepFrozen(value, seen = new Set()) {
  if (value === null || typeof value !== "object" || seen.has(value)) return;
  seen.add(value);
  assert.equal(Object.isFrozen(value), true);
  for (const nested of Object.values(value)) assertDeepFrozen(nested, seen);
}

function independentTwoSlotOracle(recipeIds) {
  const candidates = [];
  for (const first of recipeIds) {
    for (const second of recipeIds) {
      const assignment = [first, second];
      candidates.push({ assignment, dishes: new Set(assignment).size });
    }
  }
  candidates.sort(
    (left, right) =>
      left.dishes - right.dishes ||
      left.assignment.join("\u0000").localeCompare(right.assignment.join("\u0000"), "en"),
  );
  return candidates[0];
}

test("public Domain values and the exact Planner produce one canonical global optimum", async () => {
  const application = await import("@lodya/application");
  const domain = await import("@lodya/domain");
  assert.equal(domain.EXACT_PLANNER_VERSION, "lodya-exact-v1");
  assert.equal(typeof domain.validatePlanningScope, "function");
  assert.equal(typeof domain.validateCustomerMenu, "function");
  assert.equal(typeof domain.validateKitchenDayPlan, "function");
  assert.equal(typeof domain.countDailyDishes, "function");
  assert.equal(typeof domain.previousServiceDate, "function");
  assert.equal(typeof application.createExactKitchenDayPlanner, "function");

  const fixture = await readFixture();
  const inputs = freezeInputs(domain, fixture);
  const scope = requireValidScope(domain, {
    serviceDate: fixture.service_date,
    entries: [makeEntry(inputs, 0), makeEntry(inputs, 1)],
    recipes: inputs.recipes,
    plannerVersion: fixture.planner_version,
    searchBudget: { maximumExploredNodes: 100 },
  });

  const result = application.createExactKitchenDayPlanner().plan(scope);
  assert.deepEqual(result, {
    kind: "success",
    kitchenDayPlan: kitchenDayPlanJsonToCandidate(fixture.expected_shared_plan),
    dailyDishCount: 1,
    exploredNodes: fixture.expected_shared_explored_nodes,
    plannerVersion: fixture.planner_version,
  });
  assert.equal(domain.countDailyDishes(result.kitchenDayPlan), 1);
  assert.deepEqual(independentTwoSlotOracle(inputs.recipes.slice(0, 2).map(({ id }) => id)), {
    assignment: [inputs.recipes[0].id, inputs.recipes[0].id],
    dishes: result.dailyDishCount,
  });
  assertDeepFrozen(scope);
  assertDeepFrozen(result);
});

test("empty, fixed-only, infeasible, and exact Search Budget results remain distinct", async () => {
  const application = await import("@lodya/application");
  const domain = await import("@lodya/domain");
  const fixture = await readFixture();
  const inputs = freezeInputs(domain, fixture);
  const planner = application.createExactKitchenDayPlanner();

  const emptyScope = requireValidScope(domain, {
    serviceDate: fixture.service_date,
    entries: [],
    recipes: inputs.recipes,
    plannerVersion: fixture.planner_version,
    searchBudget: { maximumExploredNodes: 0 },
  });
  assert.deepEqual(planner.plan(emptyScope), {
    kind: "success",
    kitchenDayPlan: { serviceDate: fixture.service_date, customerMenus: [] },
    dailyDishCount: 0,
    exploredNodes: 0,
    plannerVersion: fixture.planner_version,
  });

  const fixedBreakfast = validated(
    domain.validatePlanTemplate({
      ...planTemplateJsonToCandidate(fixture.plan_templates[0]),
      templateDays: [
        {
          mealRequirements: planTemplateJsonToCandidate(
            fixture.plan_templates[0],
          ).templateDays[0].mealRequirements.map((requirement) =>
            requirement.mealType === "BREAKFAST"
              ? { ...requirement, fixedRecipeIds: [inputs.recipes[0].id] }
              : requirement,
          ),
        },
      ],
    }),
    "planTemplate",
  );
  const fixedScope = requireValidScope(domain, {
    serviceDate: fixture.service_date,
    entries: [
      makeEntry(inputs, 0, { templateDay: fixedBreakfast.templateDays[0] }),
      makeEntry(inputs, 1, { templateDay: inputs.planTemplates[1].templateDays[0] }),
    ],
    recipes: inputs.recipes,
    plannerVersion: fixture.planner_version,
    searchBudget: { maximumExploredNodes: 0 },
  });
  const fixedResult = planner.plan(fixedScope);
  assert.equal(fixedResult.kind, "success");
  assert.equal(fixedResult.dailyDishCount, 1);
  assert.equal(fixedResult.exploredNodes, 0);

  const requiresTwo = validated(
    domain.validatePlanTemplate({
      ...planTemplateJsonToCandidate(fixture.plan_templates[0]),
      templateDays: [
        {
          mealRequirements: planTemplateJsonToCandidate(
            fixture.plan_templates[0],
          ).templateDays[0].mealRequirements.map((requirement) =>
            requirement.mealType === "BREAKFAST"
              ? { ...requirement, requiredRecipeCount: 2 }
              : requirement,
          ),
        },
      ],
    }),
    "planTemplate",
  );
  const impossibleScope = requireValidScope(domain, {
    serviceDate: fixture.service_date,
    entries: [makeEntry(inputs, 0, { templateDay: requiresTwo.templateDays[0] })],
    recipes: [inputs.recipes[0]],
    plannerVersion: fixture.planner_version,
    searchBudget: { maximumExploredNodes: 2 },
  });
  assert.deepEqual(planner.plan(impossibleScope), {
    kind: "infeasible",
    exploredNodes: 2,
    plannerVersion: fixture.planner_version,
  });

  const sharedCandidate = {
    serviceDate: fixture.service_date,
    entries: [makeEntry(inputs, 0), makeEntry(inputs, 1)],
    recipes: inputs.recipes.slice(0, 2),
    plannerVersion: fixture.planner_version,
  };
  for (const maximumExploredNodes of [1, 2]) {
    const limited = planner.plan(
      requireValidScope(domain, {
        ...sharedCandidate,
        searchBudget: { maximumExploredNodes },
      }),
    );
    assert.deepEqual(limited, {
      kind: "search_budget_exceeded",
      exploredNodes: maximumExploredNodes,
      plannerVersion: fixture.planner_version,
    });
    assert.equal("kitchenDayPlan" in limited, false);
    assert.equal("dailyDishCount" in limited, false);
  }
});

test("Between-Day Tags inspect only the previous calendar date and matching Meal Type", async () => {
  const application = await import("@lodya/application");
  const domain = await import("@lodya/domain");
  const fixture = await readFixture();
  const inputs = freezeInputs(domain, fixture);
  assert.equal(domain.previousServiceDate("2026-03-01"), "2026-02-28");
  assert.equal(domain.previousServiceDate("2024-03-01"), "2024-02-29");
  assert.equal(domain.previousServiceDate("2025-01-01"), "2024-12-31");
  assert.equal(domain.previousServiceDate("0001-01-01"), null);

  const prior = validated(
    domain.validateCustomerMenu(customerMenuJsonToCandidate(fixture.prior_customer_menu), {
      customer: inputs.customers[0],
      templateDay: inputs.planTemplates[0].templateDays[0],
      recipes: inputs.recipes,
      priorCustomerMenu: null,
    }),
    "customerMenu",
  );
  const scope = requireValidScope(domain, {
    serviceDate: fixture.service_date,
    entries: [makeEntry(inputs, 0, { priorCustomerMenu: prior })],
    recipes: inputs.recipes.slice(0, 2),
    plannerVersion: fixture.planner_version,
    searchBudget: { maximumExploredNodes: 1 },
  });
  const result = application.createExactKitchenDayPlanner().plan(scope);
  assert.equal(result.kind, "success");
  assert.deepEqual(result.kitchenDayPlan.customerMenus[0].plannedMeals[0].recipeIds, [
    inputs.recipes[1].id,
  ]);
  assert.equal(result.exploredNodes, 1);
});

test("the Scope Builder canonicalizes real Leaf 5 records before one coordinated plan", async (t) => {
  const adapters = await import("@lodya/adapters");
  const api = await import("@lodya/api");
  const application = await import("@lodya/application");
  const domain = await import("@lodya/domain");
  assert.equal(typeof application.createPlanningScopeBuilder, "function");
  assert.equal(typeof application.createGenerateKitchenDayPlanUseCase, "function");

  const fixture = await readFixture();
  const inputs = freezeInputs(domain, fixture);
  const directory = await mkdtemp(join(tmpdir(), "lodya-planner-contract-"));
  const databasePath = join(directory, "lodya.sqlite");
  let runtime;
  const store = adapters.openSqliteLodyaStore(databasePath);
  let storeClosed = false;
  t.after(async () => {
    if (runtime !== undefined) await runtime.close();
    if (!storeClosed) store.close();
    await rm(directory, { recursive: true, force: true });
  });

  for (const recipe of [...inputs.recipes].reverse()) {
    assert.deepEqual(await store.recipeRepository.insert(recipe), { kind: "inserted" });
  }
  for (const customer of inputs.customers) {
    assert.deepEqual(await store.customerRepository.insert(customer), { kind: "inserted" });
  }
  for (const planTemplate of inputs.planTemplates) {
    assert.deepEqual(await store.planTemplateRepository.insert(planTemplate), {
      kind: "inserted",
    });
  }
  for (const subscription of [...inputs.subscriptions].reverse()) {
    assert.deepEqual(await store.subscriptionRepository.insert(subscription), {
      kind: "inserted",
    });
  }

  const activeSubscriptionQuery = application.createActiveSubscriptionQuery(
    store.subscriptionRepository,
    store.customerRepository,
    store.planTemplateRepository,
  );
  const historyCalls = [];
  const priorCustomerMenuReader = {
    async findCustomerMenu(customerId, serviceDate) {
      historyCalls.push([customerId, serviceDate]);
      return null;
    },
  };
  const scopeBuilder = application.createPlanningScopeBuilder(
    activeSubscriptionQuery,
    store.recipeRepository,
    priorCustomerMenuReader,
  );
  const input = {
    serviceDate: fixture.service_date,
    searchBudget: { maximumExploredNodes: 100 },
  };
  const built = await scopeBuilder.buildPlanningScope({
    ...input,
    plannerVersion: fixture.planner_version,
  });
  assert.equal(built.kind, "success");
  assert.deepEqual(
    built.planningScope.entries.map(({ subscription }) => subscription.id),
    inputs.subscriptions.map(({ id }) => id),
  );
  assert.deepEqual(
    built.planningScope.recipes.map(({ id }) => id),
    [...inputs.recipes].sort((left, right) => left.id.localeCompare(right.id)).map(({ id }) => id),
  );
  assert.deepEqual(historyCalls, [
    [inputs.customers[0].id, fixture.previous_service_date],
    [inputs.customers[1].id, fixture.previous_service_date],
  ]);

  const planner = application.createExactKitchenDayPlanner();
  const generation = application.createGenerateKitchenDayPlanUseCase(scopeBuilder, planner);
  const generated = await generation.generateKitchenDayPlan(input);
  assert.equal(generated.kind, "success");
  assert.equal(generated.dailyDishCount, 1);
  assert.equal(generated.plannerVersion, fixture.planner_version);

  const tableNames = store.database
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name")
    .all()
    .map(({ name }) => name);
  for (const forbiddenTable of ["customer_menus", "kitchen_day_plans", "planned_meals"]) {
    assert.equal(tableNames.includes(forbiddenTable), false);
  }
  store.close();
  storeClosed = true;

  runtime = await api.startLodyaApi({ databasePath, port: 0 });
  const response = await fetch(
    `${runtime.origin}/api/kitchen-day-plans?service_date=${fixture.service_date}`,
  );
  assert.equal(response.status, 404);
  assert.deepEqual(await response.json(), {
    error: {
      code: "ROUTE_NOT_FOUND",
      message: "The requested local route was not found.",
      issues: [],
    },
  });
});

test("the Scope Builder reports exact missing-Recipe paths and stable shuffled inputs", async () => {
  const application = await import("@lodya/application");
  const domain = await import("@lodya/domain");
  const fixture = await readFixture();
  const inputs = freezeInputs(domain, fixture);
  const historyCalls = [];
  const history = {
    async findCustomerMenu(customerId, serviceDate) {
      historyCalls.push([customerId, serviceDate]);
      return null;
    },
  };
  const reversedEntries = [makeEntry(inputs, 1), makeEntry(inputs, 0)].map(
    ({ priorCustomerMenu: _priorCustomerMenu, ...entry }) => entry,
  );
  const builder = application.createPlanningScopeBuilder(
    { loadActiveSubscriptions: async () => ({ kind: "success", entries: reversedEntries }) },
    repository([...inputs.recipes].reverse()),
    history,
  );
  const built = await builder.buildPlanningScope({
    serviceDate: fixture.service_date,
    plannerVersion: fixture.planner_version,
    searchBudget: { maximumExploredNodes: 100 },
  });
  assert.equal(built.kind, "success");
  assert.deepEqual(
    built.planningScope.entries.map(({ subscription }) => subscription.id),
    inputs.subscriptions.map(({ id }) => id),
  );
  assert.deepEqual(
    built.planningScope.recipes.map(({ id }) => id),
    inputs.recipes.map(({ id }) => id),
  );
  assert.deepEqual(historyCalls, [
    [inputs.customers[0].id, fixture.previous_service_date],
    [inputs.customers[1].id, fixture.previous_service_date],
  ]);

  const missingTemplateDay = {
    mealRequirements: inputs.planTemplates[0].templateDays[0].mealRequirements.map((requirement) =>
      requirement.mealType === "BREAKFAST"
        ? { ...requirement, fixedRecipeIds: [fixture.missing_recipe_id] }
        : requirement,
    ),
  };
  const missingBuilder = application.createPlanningScopeBuilder(
    {
      loadActiveSubscriptions: async () => ({
        kind: "success",
        entries: [
          {
            ...reversedEntries[1],
            templateDay: missingTemplateDay,
          },
        ],
      }),
    },
    repository(inputs.recipes),
    history,
  );
  assert.deepEqual(
    await missingBuilder.buildPlanningScope({
      serviceDate: fixture.service_date,
      plannerVersion: fixture.planner_version,
      searchBudget: { maximumExploredNodes: 100 },
    }),
    {
      kind: "recipe_not_found",
      recipeId: fixture.missing_recipe_id,
      path: "/entries/0/template_day/meal_requirements/0/fixed_recipe_ids/0",
    },
  );
});

test("modern planning packages contain no legacy Cartesian-product dependency", async () => {
  for (const packagePath of ["packages/domain/src", "packages/application/src"]) {
    for (const path of await productionTypeScriptFiles(join(REPOSITORY_ROOT, packagePath))) {
      const source = await readFile(path, "utf8");
      assert.doesNotMatch(source, /cartesianProduct/);
      for (const match of source.matchAll(/(?:from|import)\s*(?:\([^)]*)?["']([^"']+)["']/g)) {
        const specifier = match[1];
        if (!specifier.startsWith(".")) continue;
        const target = resolve(dirname(path), specifier);
        assert.equal(
          target.startsWith(`${join(REPOSITORY_ROOT, "src")}/`),
          false,
          `${path} imports legacy source ${specifier}`,
        );
      }
    }
  }
});

function repository(values) {
  const records = new Map(values.map((value) => [value.id, value]));
  return {
    list: async () => [...records.values()],
    find: async (id) => records.get(id) ?? null,
    insert: async () => ({ kind: "inserted" }),
    replace: async () => ({ kind: "replaced" }),
  };
}

async function productionTypeScriptFiles(directory) {
  const paths = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) paths.push(...(await productionTypeScriptFiles(path)));
    else if (entry.name.endsWith(".ts") && !entry.name.endsWith(".test.ts")) paths.push(path);
  }
  return paths.sort();
}
