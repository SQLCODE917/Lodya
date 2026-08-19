import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

const FIXTURE_URL = new URL("../fixtures/customer-constraints-contract-v1.json", import.meta.url);

async function readFixture() {
  return JSON.parse(await readFile(FIXTURE_URL, "utf8"));
}

async function requestJson(origin, path, options = {}) {
  const headers =
    options.body === undefined && options.rawBody === undefined
      ? undefined
      : { "content-type": "application/json" };
  const response = await fetch(`${origin}${path}`, {
    method: options.method ?? "GET",
    headers,
    body:
      options.rawBody ?? (options.body === undefined ? undefined : JSON.stringify(options.body)),
  });
  assert.match(response.headers.get("content-type") ?? "", /^application\/json\b/);
  return { status: response.status, body: await response.json() };
}

function mutableCustomer(customer) {
  const { id: _id, ...mutable } = customer;
  return mutable;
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

test("the public Domain evaluates exact Customer Constraint matches in Recipe order", async () => {
  const domain = await import("@lodya/domain");
  assert.equal(typeof domain.validateCustomer, "function");
  assert.equal(typeof domain.evaluateRecipeEligibility, "function");

  const fixture = await readFixture();
  const customerResult = domain.validateCustomer(customerJsonToCandidate(fixture.valid_customer));
  assert.equal(customerResult.kind, "valid");
  const recipes = fixture.recipes.map((recipe) => {
    const result = domain.validateRecipe(recipeJsonToCandidate(recipe));
    assert.equal(result.kind, "valid");
    return result.recipe;
  });

  assert.deepEqual(domain.evaluateRecipeEligibility(customerResult.customer, recipes), {
    eligibleRecipes: [recipes[1]],
    exclusions: [
      { recipe: recipes[0], excludedConstraintTag: "NO_LACTOSE" },
      { recipe: recipes[2], excludedConstraintTag: "NO_PORK" },
    ],
  });
});

test("the public Customer API survives restart and preserves exact outcomes", async (t) => {
  const api = await import("@lodya/api");
  assert.equal(typeof api.startLodyaApi, "function", "@lodya/api must export startLodyaApi");
  assert.equal(typeof api.startRecipeApi, "function", "Leaf 3 startRecipeApi must remain exported");

  const fixture = await readFixture();
  const directory = await mkdtemp(join(tmpdir(), "lodya-customer-contract-"));
  const databasePath = join(directory, "lodya.sqlite");
  let runtime;

  t.after(async () => {
    if (runtime !== undefined) await runtime.close();
    await rm(directory, { recursive: true, force: true });
  });

  runtime = await api.startLodyaApi({ databasePath, port: 0 });
  assert.equal(new URL(runtime.origin).hostname, "127.0.0.1");

  assert.deepEqual(await requestJson(runtime.origin, "/api/customers"), {
    status: 200,
    body: { customers: [] },
  });

  assert.deepEqual(
    await requestJson(runtime.origin, "/api/customers", { method: "POST", rawBody: "{" }),
    { status: 400, body: fixture.expected_invalid_json_error },
  );

  assert.deepEqual(
    await requestJson(runtime.origin, "/api/customers", {
      method: "POST",
      body: { ...fixture.valid_customer, password: "not-allowed" },
    }),
    { status: 400, body: fixture.expected_account_field_error },
  );

  const { display_name: _displayName, ...missingDisplayName } = fixture.valid_customer;
  assert.deepEqual(
    await requestJson(runtime.origin, "/api/customers", {
      method: "POST",
      body: missingDisplayName,
    }),
    { status: 400, body: fixture.expected_missing_field_error },
  );

  assert.deepEqual(
    await requestJson(runtime.origin, "/api/customers", {
      method: "POST",
      body: fixture.invalid_domain_customer,
    }),
    { status: 422, body: fixture.expected_invalid_domain_error },
  );

  for (const recipe of fixture.recipes) {
    assert.deepEqual(
      await requestJson(runtime.origin, "/api/recipes", { method: "POST", body: recipe }),
      { status: 201, body: { recipe } },
    );
  }

  assert.deepEqual(
    await requestJson(runtime.origin, "/api/customers", {
      method: "POST",
      body: fixture.valid_customer,
    }),
    { status: 201, body: { customer: fixture.valid_customer } },
  );
  assert.deepEqual(
    await requestJson(runtime.origin, "/api/customers", {
      method: "POST",
      body: fixture.second_customer,
    }),
    { status: 201, body: { customer: fixture.second_customer } },
  );
  assert.deepEqual(
    await requestJson(runtime.origin, "/api/customers", {
      method: "POST",
      body: fixture.valid_customer,
    }),
    {
      status: 409,
      body: {
        error: {
          code: "CUSTOMER_ID_CONFLICT",
          message: `A Customer with identifier "${fixture.valid_customer.id}" already exists.`,
          issues: [],
        },
      },
    },
  );

  assert.deepEqual(
    await requestJson(runtime.origin, `/api/customers/${fixture.missing_customer_id}`, {
      method: "PUT",
      body: mutableCustomer(fixture.updated_customer),
    }),
    {
      status: 404,
      body: {
        error: {
          code: "CUSTOMER_NOT_FOUND",
          message: `Customer "${fixture.missing_customer_id}" was not found.`,
          issues: [],
        },
      },
    },
  );

  assert.deepEqual(
    await requestJson(runtime.origin, `/api/customers/${fixture.valid_customer.id}`, {
      method: "PUT",
      body: mutableCustomer(fixture.updated_customer),
    }),
    { status: 200, body: { customer: fixture.updated_customer } },
  );

  const orderedCustomers = [fixture.updated_customer, fixture.second_customer];
  assert.deepEqual(await requestJson(runtime.origin, "/api/customers"), {
    status: 200,
    body: { customers: orderedCustomers },
  });

  await runtime.close();
  runtime = undefined;
  runtime = await api.startLodyaApi({ databasePath, port: 0 });
  assert.deepEqual(await requestJson(runtime.origin, "/api/customers"), {
    status: 200,
    body: { customers: orderedCustomers },
  });
  assert.deepEqual(await requestJson(runtime.origin, "/api/recipes"), {
    status: 200,
    body: { recipes: fixture.recipes },
  });
});

test("the public eligibility use case reports missing references and ordered exclusions", async (t) => {
  const adapters = await import("@lodya/adapters");
  const application = await import("@lodya/application");
  const domain = await import("@lodya/domain");
  assert.equal(typeof adapters.openSqliteLodyaStore, "function");
  assert.equal(typeof application.createCustomerEligibilityUseCase, "function");

  const fixture = await readFixture();
  const store = adapters.openSqliteLodyaStore(":memory:");
  t.after(() => store.close());

  const customer = domain.validateCustomer(customerJsonToCandidate(fixture.valid_customer));
  assert.equal(customer.kind, "valid");
  assert.deepEqual(await store.customerRepository.insert(customer.customer), { kind: "inserted" });

  const recipes = fixture.recipes.map((recipe) => {
    const result = domain.validateRecipe(recipeJsonToCandidate(recipe));
    assert.equal(result.kind, "valid");
    return result.recipe;
  });
  for (const recipe of recipes) {
    assert.deepEqual(await store.recipeRepository.insert(recipe), { kind: "inserted" });
  }

  const useCase = application.createCustomerEligibilityUseCase(
    store.customerRepository,
    store.recipeRepository,
  );
  const recipeIds = fixture.recipes.map(({ id }) => id);
  assert.deepEqual(
    await useCase.evaluateCustomerRecipeEligibility({
      customerId: fixture.valid_customer.id,
      recipeIds,
    }),
    {
      kind: "success",
      eligibleRecipes: [recipes[1]],
      exclusions: [
        { recipe: recipes[0], excludedConstraintTag: "NO_LACTOSE" },
        { recipe: recipes[2], excludedConstraintTag: "NO_PORK" },
      ],
    },
  );

  assert.deepEqual(
    await useCase.evaluateCustomerRecipeEligibility({
      customerId: fixture.missing_customer_id,
      recipeIds,
    }),
    { kind: "customer_not_found", customerId: fixture.missing_customer_id },
  );
  assert.deepEqual(
    await useCase.evaluateCustomerRecipeEligibility({
      customerId: fixture.valid_customer.id,
      recipeIds: [fixture.recipes[0].id, fixture.missing_recipe_id],
    }),
    { kind: "recipe_not_found", recipeId: fixture.missing_recipe_id },
  );
  assert.deepEqual(
    await useCase.evaluateCustomerRecipeEligibility({
      customerId: fixture.valid_customer.id,
      recipeIds: [fixture.recipes[0].id, fixture.recipes[0].id],
    }),
    {
      kind: "validation",
      issues: [
        {
          path: "/recipe_ids/1",
          code: "duplicate",
          message: "Recipe references must be unique.",
        },
      ],
    },
  );
});
