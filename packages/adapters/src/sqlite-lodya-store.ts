import { DatabaseSync } from "node:sqlite";

import type {
  CustomerRepository,
  PlanTemplateRepository,
  RecipeRepository,
  SubscriptionRepository,
} from "@lodya/application";

import { SqliteCustomerRepository } from "./sqlite-customer-repository.js";
import { SqlitePlanTemplateRepository } from "./sqlite-plan-template-repository.js";
import { SqliteRecipeRepository } from "./sqlite-recipe-repository.js";
import { migratePlanTemplatesAndSubscriptions } from "./sqlite-schedule-migration.js";
import { SqliteSubscriptionRepository } from "./sqlite-subscription-repository.js";

export type SqliteLodyaStore = Readonly<{
  database: DatabaseSync;
  customerRepository: CustomerRepository;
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
    migratePlanTemplatesAndSubscriptions(database);
  } catch (error) {
    database.close();
    throw error;
  }
  return {
    database,
    customerRepository: new SqliteCustomerRepository(database),
    planTemplateRepository: new SqlitePlanTemplateRepository(database),
    recipeRepository: new SqliteRecipeRepository(database),
    subscriptionRepository: new SqliteSubscriptionRepository(database),
    close: () => database.close(),
  };
}
