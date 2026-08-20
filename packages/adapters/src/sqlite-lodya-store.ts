import { DatabaseSync } from "node:sqlite";

import type {
  CustomerRepository,
  KitchenPlanRepository,
  PlanTemplateRepository,
  RecipeRepository,
  SubscriptionRepository,
} from "@lodya/application";

import { SqliteCustomerRepository } from "./sqlite-customer-repository.js";
import { migrateKitchenPlanPersistence } from "./sqlite-kitchen-plan-migration.js";
import { SqliteKitchenPlanRepository } from "./sqlite-kitchen-plan-repository.js";
import { SqlitePlanTemplateRepository } from "./sqlite-plan-template-repository.js";
import { SqliteRecipeRepository } from "./sqlite-recipe-repository.js";
import { SqliteSubscriptionRepository } from "./sqlite-subscription-repository.js";

export type SqliteLodyaStore = Readonly<{
  database: DatabaseSync;
  customerRepository: CustomerRepository;
  kitchenPlanRepository: KitchenPlanRepository;
  planTemplateRepository: PlanTemplateRepository;
  recipeRepository: RecipeRepository;
  subscriptionRepository: SubscriptionRepository;
  close(): void;
}>;

export function openSqliteLodyaStore(databasePath: string): SqliteLodyaStore {
  const database = new DatabaseSync(databasePath, { timeout: 5_000 });
  try {
    database.exec("PRAGMA foreign_keys = ON");
    if (databasePath !== ":memory:") database.exec("PRAGMA journal_mode = WAL");
    migrateKitchenPlanPersistence(database);
  } catch (error) {
    database.close();
    throw error;
  }
  const kitchenPlanRepository = new SqliteKitchenPlanRepository(database);
  return {
    database,
    customerRepository: new SqliteCustomerRepository(database),
    kitchenPlanRepository,
    planTemplateRepository: new SqlitePlanTemplateRepository(database),
    recipeRepository: new SqliteRecipeRepository(database),
    subscriptionRepository: new SqliteSubscriptionRepository(database),
    close: () => database.close(),
  };
}
