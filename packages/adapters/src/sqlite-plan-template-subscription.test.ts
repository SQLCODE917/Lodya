import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";

import {
  type Customer,
  type PlanTemplate,
  type Recipe,
  type Subscription,
  validateCustomer,
  validatePlanTemplate,
  validateRecipe,
  validateSubscription,
} from "@lodya/domain";
import { afterEach, describe, expect, it } from "vitest";

import {
  mapPlanTemplateToRows,
  mapRowsToPlanTemplate,
  mapRowToSubscription,
  mapSubscriptionToRow,
  PlanTemplateMappingError,
  SubscriptionMappingError,
} from "./sqlite-schedule-mapping.js";
import {
  migratePlanTemplatesAndSubscriptions,
  PLAN_TEMPLATES_SUBSCRIPTIONS_MIGRATION,
  SUBSCRIPTION_OVERLAP_DIAGNOSTIC,
} from "./sqlite-schedule-migration.js";
import { openSqliteLodyaStore } from "./sqlite-lodya-store.js";
import { migrateCustomerConstraints } from "./sqlite-customer-migration.js";
import { SqliteMigrationError } from "./sqlite-recipe-migration.js";

const RECIPE_ID = "11111111-1111-4111-8111-111111111111";
const CUSTOMER_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const TEMPLATE_ID = "44444444-4444-4444-8444-444444444444";
const SUBSCRIPTION_ID = "66666666-6666-4666-8666-666666666666";
const directories: string[] = [];

afterEach(async () => {
  await Promise.all(directories.splice(0).map((directory) => rm(directory, { recursive: true })));
});

async function databasePath(): Promise<string> {
  const directory = await mkdtemp(join(tmpdir(), "lodya-sqlite-schedule-"));
  directories.push(directory);
  return join(directory, "lodya.sqlite");
}

function recipe(): Recipe {
  const result = validateRecipe({
    id: RECIPE_ID,
    name: "Eggs",
    mealTypes: ["BREAKFAST"],
    customerConstraintTags: [],
    withinMealTags: [],
    betweenDayTags: [],
  });
  if (result.kind !== "valid") throw new Error("invalid Recipe fixture");
  return result.recipe;
}

function customer(): Customer {
  const result = validateCustomer({ id: CUSTOMER_ID, displayName: "Ada", constraints: [] });
  if (result.kind !== "valid") throw new Error("invalid Customer fixture");
  return result.customer;
}

function requirements(fixedRecipeIds: readonly string[] = []) {
  return ["BREAKFAST", "LUNCH", "DINNER", "SNACK", "DRINK"].map((mealType, position) => ({
    mealType,
    requiredRecipeCount: position === 0 ? fixedRecipeIds.length : 0,
    fixedRecipeIds: position === 0 ? fixedRecipeIds : [],
  }));
}

function planTemplate(overrides: Partial<{ name: string }> = {}): PlanTemplate {
  const result = validatePlanTemplate({
    id: TEMPLATE_ID,
    name: "Standard",
    templateDays: [
      { mealRequirements: requirements([RECIPE_ID]) },
      { mealRequirements: requirements() },
    ],
    ...overrides,
  });
  if (result.kind !== "valid") throw new Error("invalid Plan Template fixture");
  return result.planTemplate;
}

function subscription(
  overrides: Partial<{
    id: string;
    customerId: string;
    startDate: string;
    endDate: string;
  }> = {},
): Subscription {
  const result = validateSubscription({
    id: SUBSCRIPTION_ID,
    customerId: CUSTOMER_ID,
    planTemplateId: TEMPLATE_ID,
    startDate: "2026-03-01",
    endDate: "2026-03-03",
    ...overrides,
  });
  if (result.kind !== "valid") throw new Error("invalid Subscription fixture");
  return result.subscription;
}

async function preparedStore(path = ":memory:") {
  const store = openSqliteLodyaStore(path);
  await store.recipeRepository.insert(recipe());
  await store.customerRepository.insert(customer());
  await store.planTemplateRepository.insert(planTemplate());
  return store;
}

describe("migration 003", () => {
  it("migrates empty and v2 databases idempotently", () => {
    for (const startAtVersionTwo of [false, true]) {
      const database = new DatabaseSync(":memory:");
      if (startAtVersionTwo) migrateCustomerConstraints(database);
      migratePlanTemplatesAndSubscriptions(database);
      migratePlanTemplatesAndSubscriptions(database);
      expect(
        database
          .prepare("SELECT version, name FROM lodya_schema_migrations ORDER BY version")
          .all(),
      ).toEqual([
        { version: 1, name: "001_recipe_catalog" },
        { version: 2, name: "002_customer_constraints" },
        { version: 3, name: PLAN_TEMPLATES_SUBSCRIPTIONS_MIGRATION.name },
      ]);
      database.close();
    }
  });

  it("rejects checksum drift and rolls back failures", () => {
    const drifted = new DatabaseSync(":memory:");
    migratePlanTemplatesAndSubscriptions(drifted);
    drifted
      .prepare("UPDATE lodya_schema_migrations SET checksum = 'changed' WHERE version = 3")
      .run();
    expect(() => migratePlanTemplatesAndSubscriptions(drifted)).toThrowError(SqliteMigrationError);
    drifted.close();

    const failed = new DatabaseSync(":memory:");
    migrateCustomerConstraints(failed);
    failed.exec("CREATE TABLE plan_templates (id TEXT)");
    expect(() => migratePlanTemplatesAndSubscriptions(failed)).toThrow();
    expect(
      failed.prepare("SELECT version FROM lodya_schema_migrations ORDER BY version").all(),
    ).toEqual([{ version: 1 }, { version: 2 }]);
    expect(
      failed.prepare("SELECT name FROM sqlite_schema WHERE name = 'plan_template_days'").get(),
    ).toBeUndefined();
    failed.close();
  });
});

describe("schedule SQLite mappings", () => {
  it("round-trips every aggregate field and child order", () => {
    const expected = planTemplate();
    const rows = mapPlanTemplateToRows(expected);
    expect(
      mapRowsToPlanTemplate(
        rows.planTemplate,
        [...rows.templateDays].reverse(),
        [...rows.mealRequirements].reverse(),
        [...rows.fixedRecipes].reverse(),
      ),
    ).toEqual(expected);
    const expectedSubscription = subscription();
    expect(mapRowToSubscription(mapSubscriptionToRow(expectedSubscription))).toEqual(
      expectedSubscription,
    );
  });

  it("reports malformed Plan Template rows with aggregate identity and ordered issues", () => {
    expect(() =>
      mapRowsToPlanTemplate(
        { id: TEMPLATE_ID, name: " Standard " },
        [{ planTemplateId: TEMPLATE_ID, position: 1 }],
        [],
        [],
      ),
    ).toThrowError(
      new PlanTemplateMappingError(TEMPLATE_ID, [
        {
          path: "/template_days/0/position",
          code: "invalid_stored_position",
          message: "Stored collection positions must be contiguous from zero.",
        },
      ]),
    );
  });

  it("reports malformed Subscription rows exactly", () => {
    expect(() =>
      mapRowToSubscription({
        id: SUBSCRIPTION_ID,
        customerId: CUSTOMER_ID,
        planTemplateId: TEMPLATE_ID,
        startDate: "2026-02-30",
        endDate: "2026-03-01",
      }),
    ).toThrowError(
      new SubscriptionMappingError(SUBSCRIPTION_ID, [
        {
          path: "/start_date",
          code: "invalid_service_date",
          message: "Service Dates must be real calendar dates in YYYY-MM-DD format.",
        },
      ]),
    );
  });
});

describe("schedule SQLite repositories", () => {
  it("preserves Plan Templates and Subscriptions after reopen", async () => {
    const path = await databasePath();
    const first = await preparedStore(path);
    const expectedTemplate = planTemplate();
    const expectedSubscription = subscription();
    expect(await first.planTemplateRepository.find(expectedTemplate.id)).toEqual(expectedTemplate);
    expect(await first.subscriptionRepository.insert(expectedSubscription)).toEqual({
      kind: "inserted",
    });
    first.close();

    const reopened = openSqliteLodyaStore(path);
    expect(await reopened.planTemplateRepository.list()).toEqual([expectedTemplate]);
    expect(await reopened.subscriptionRepository.list()).toEqual([expectedSubscription]);
    reopened.close();
  });

  it("returns Plan Template conflict/not-found and atomically replaces children", async () => {
    const store = await preparedStore();
    expect(await store.planTemplateRepository.insert(planTemplate())).toEqual({ kind: "conflict" });
    const missing = { ...planTemplate(), id: "55555555-5555-4555-8555-555555555555" as never };
    expect(await store.planTemplateRepository.replace(missing)).toEqual({ kind: "not_found" });
    const updated = planTemplate({ name: "Updated" });
    expect(await store.planTemplateRepository.replace(updated)).toEqual({ kind: "replaced" });
    expect(await store.planTemplateRepository.find(updated.id)).toEqual(updated);

    store.database.exec(`
      CREATE TRIGGER reject_fixed BEFORE INSERT ON plan_template_fixed_recipes
      BEGIN SELECT RAISE(ABORT, 'rejected fixed'); END
    `);
    await expect(
      store.planTemplateRepository.replace(planTemplate({ name: "Not persisted" })),
    ).rejects.toThrow("rejected fixed");
    expect(await store.planTemplateRepository.find(updated.id)).toEqual(updated);
    store.close();
  });

  it("enforces Recipe, Customer, Plan Template, Meal Type, count, and range constraints", async () => {
    const store = openSqliteLodyaStore(":memory:");
    expect(() =>
      store.database
        .prepare(
          "INSERT INTO subscriptions (id, customer_id, plan_template_id, start_date, end_date) VALUES (?, ?, ?, '2026-03-01', '2026-03-01')",
        )
        .run(SUBSCRIPTION_ID, CUSTOMER_ID, TEMPLATE_ID),
    ).toThrow(/FOREIGN KEY/);
    await store.recipeRepository.insert(recipe());
    await store.customerRepository.insert(customer());
    await store.planTemplateRepository.insert(planTemplate());
    expect(() =>
      store.database
        .prepare(
          "INSERT INTO plan_template_meal_requirements (plan_template_id, template_day_position, position, meal_type, required_recipe_count) VALUES (?, 0, 8, 'BRUNCH', 1)",
        )
        .run(TEMPLATE_ID),
    ).toThrow(/CHECK constraint/);
    expect(() =>
      store.database
        .prepare(
          "INSERT INTO plan_template_meal_requirements (plan_template_id, template_day_position, position, meal_type, required_recipe_count) VALUES (?, 0, 8, 'BREAKFAST', -1)",
        )
        .run(TEMPLATE_ID),
    ).toThrow(/CHECK constraint/);
    expect(() =>
      store.database
        .prepare(
          "INSERT INTO subscriptions (id, customer_id, plan_template_id, start_date, end_date) VALUES (?, ?, ?, '2026-03-02', '2026-03-01')",
        )
        .run(SUBSCRIPTION_ID, CUSTOMER_ID, TEMPLATE_ID),
    ).toThrow(/CHECK constraint/);
    store.close();
  });

  it.each([
    ["touching", "2026-03-03", "2026-03-05", "overlap"],
    ["enclosing", "2026-02-28", "2026-03-04", "overlap"],
    ["enclosed", "2026-03-02", "2026-03-02", "overlap"],
    ["adjacent", "2026-03-04", "2026-03-05", "inserted"],
  ])("enforces %s range relation", async (_label, startDate, endDate, kind) => {
    const store = await preparedStore();
    expect(await store.subscriptionRepository.insert(subscription())).toEqual({ kind: "inserted" });
    const candidate = subscription({
      id: "77777777-7777-4777-8777-777777777777",
      startDate,
      endDate,
    });
    expect(await store.subscriptionRepository.insert(candidate)).toEqual({ kind });
    store.close();
  });

  it("translates only the exact overlap trigger and supports update self-exclusion", async () => {
    const store = await preparedStore();
    const original = subscription();
    await store.subscriptionRepository.insert(original);
    expect(
      await store.subscriptionRepository.replace({ ...original, endDate: "2026-03-04" as never }),
    ).toEqual({
      kind: "replaced",
    });
    expect(await store.subscriptionRepository.insert(original)).toEqual({ kind: "id_conflict" });
    const missing = subscription({ id: "77777777-7777-4777-8777-777777777777" });
    expect(await store.subscriptionRepository.replace(missing)).toEqual({ kind: "not_found" });
    store.database.exec(`
      CREATE TRIGGER unrelated BEFORE INSERT ON subscriptions
      WHEN NEW.id = '88888888-8888-4888-8888-888888888888'
      BEGIN SELECT RAISE(ABORT, 'unrelated failure'); END
    `);
    await expect(
      store.subscriptionRepository.insert(
        subscription({
          id: "88888888-8888-4888-8888-888888888888",
          customerId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
        }),
      ),
    ).rejects.toThrow("unrelated failure");
    expect(SUBSCRIPTION_OVERLAP_DIAGNOSTIC).toBe("LODY_SUBSCRIPTION_DATE_CONFLICT");
    store.close();
  });

  it("loads active ranges inclusively in identifier order", async () => {
    const store = await preparedStore();
    await store.subscriptionRepository.insert(subscription());
    expect(await store.subscriptionRepository.findActive("2026-03-01" as never)).toEqual([
      subscription(),
    ]);
    expect(await store.subscriptionRepository.findActive("2026-03-03" as never)).toEqual([
      subscription(),
    ]);
    expect(await store.subscriptionRepository.findActive("2026-03-04" as never)).toEqual([]);
    store.close();
  });
});
