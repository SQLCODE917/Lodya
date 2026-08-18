import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

const ROOT_PACKAGE = "@lodya/api";
const FIXTURE_URL = new URL("../fixtures/recipe-catalog-contract-v1.json", import.meta.url);
const SEED_URL = new URL(
  "../../../../fixtures/development/recipe-catalog-v1.json",
  import.meta.url,
);
const LEGACY_RECIPE_URL = new URL("../../../../src/data/recipes.ts", import.meta.url);
const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const TAG = /^[A-Z][A-Z0-9_]*$/;
const MEAL_TYPES = new Set(["BREAKFAST", "LUNCH", "DINNER", "SNACK", "DRINK"]);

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

function mutableRecipe(recipe) {
  const { id: _id, ...mutable } = recipe;
  return mutable;
}

test("the development seed is explicit, deterministic, and canonical", async () => {
  const fixture = JSON.parse(await readFile(SEED_URL, "utf8"));
  const source = await readFile(LEGACY_RECIPE_URL);
  assert.equal(fixture.schema_version, 1);
  assert.equal(fixture.generator_version, "legacy-recipe-fixture-v1");
  assert.equal(fixture.source_sha256, createHash("sha256").update(source).digest("hex"));
  assert.equal(fixture.recipes.length, 100);
  assert.equal(new Set(fixture.recipes.map(({ id }) => id)).size, 100);

  for (const recipe of fixture.recipes) {
    assert.deepEqual(Object.keys(recipe), [
      "id",
      "name",
      "meal_types",
      "customer_constraint_tags",
      "within_meal_tags",
      "between_day_tags",
    ]);
    assert.match(recipe.id, UUID_V4);
    assert.equal(recipe.name.trim(), recipe.name);
    assert.notEqual(recipe.name, "");
    assert.ok(recipe.meal_types.length > 0);
    assert.ok(recipe.meal_types.every((mealType) => MEAL_TYPES.has(mealType)));
    assert.deepEqual(recipe.customer_constraint_tags, []);
    assert.ok(recipe.within_meal_tags.every((tag) => TAG.test(tag)));
    assert.ok(recipe.between_day_tags.every((tag) => TAG.test(tag)));
  }
});

test("the public Recipe Catalog survives restart and preserves exact HTTP outcomes", async (t) => {
  const api = await import(ROOT_PACKAGE);
  assert.equal(typeof api.startRecipeApi, "function", `${ROOT_PACKAGE} must export startRecipeApi`);

  const fixture = await readFixture();
  const directory = await mkdtemp(join(tmpdir(), "lodya-recipe-contract-"));
  const databasePath = join(directory, "lodya.sqlite");
  let runtime;

  t.after(async () => {
    if (runtime !== undefined) await runtime.close();
    await rm(directory, { recursive: true, force: true });
  });

  runtime = await api.startRecipeApi({ databasePath, port: 0 });
  assert.equal(new URL(runtime.origin).hostname, "127.0.0.1");

  assert.deepEqual(await requestJson(runtime.origin, "/api/recipes"), {
    status: 200,
    body: { recipes: [] },
  });

  assert.deepEqual(
    await requestJson(runtime.origin, "/api/recipes", {
      method: "POST",
      rawBody: "{",
    }),
    { status: 400, body: fixture.expected_invalid_json_error },
  );

  assert.deepEqual(
    await requestJson(runtime.origin, "/api/recipes", {
      method: "POST",
      body: { ...fixture.valid_recipe, unexpected: true },
    }),
    { status: 400, body: fixture.expected_unknown_field_error },
  );

  assert.deepEqual(
    await requestJson(runtime.origin, "/api/recipes", {
      method: "POST",
      body: fixture.invalid_domain_recipe,
    }),
    { status: 422, body: fixture.expected_invalid_domain_error },
  );

  assert.deepEqual(
    await requestJson(runtime.origin, "/api/recipes", {
      method: "POST",
      body: fixture.valid_recipe,
    }),
    { status: 201, body: { recipe: fixture.valid_recipe } },
  );

  assert.deepEqual(
    await requestJson(runtime.origin, "/api/recipes", {
      method: "POST",
      body: fixture.valid_recipe,
    }),
    {
      status: 409,
      body: {
        error: {
          code: "RECIPE_ID_CONFLICT",
          message: `A Recipe with identifier "${fixture.valid_recipe.id}" already exists.`,
          issues: [],
        },
      },
    },
  );

  assert.deepEqual(
    await requestJson(runtime.origin, `/api/recipes/${fixture.missing_recipe_id}`, {
      method: "PUT",
      body: mutableRecipe(fixture.updated_recipe),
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
    await requestJson(runtime.origin, `/api/recipes/${fixture.valid_recipe.id}`, {
      method: "PUT",
      body: mutableRecipe(fixture.updated_recipe),
    }),
    { status: 200, body: { recipe: fixture.updated_recipe } },
  );

  await runtime.close();
  runtime = undefined;

  runtime = await api.startRecipeApi({ databasePath, port: 0 });
  assert.deepEqual(await requestJson(runtime.origin, "/api/recipes"), {
    status: 200,
    body: { recipes: [fixture.updated_recipe] },
  });
});
