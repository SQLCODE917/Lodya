import { DatabaseSync } from "node:sqlite";

import type { CustomerRepository, RecipeRepository } from "@lodya/application";

import { migrateCustomerConstraints } from "./sqlite-customer-migration.js";
import { SqliteCustomerRepository } from "./sqlite-customer-repository.js";
import { SqliteRecipeRepository } from "./sqlite-recipe-repository.js";

export type SqliteLodyaStore = Readonly<{
  database: DatabaseSync;
  customerRepository: CustomerRepository;
  recipeRepository: RecipeRepository;
  close(): void;
}>;

export function openSqliteLodyaStore(databasePath: string): SqliteLodyaStore {
  const database = new DatabaseSync(databasePath, { timeout: 5_000 });
  try {
    database.exec("PRAGMA foreign_keys = ON");
    if (databasePath !== ":memory:") database.exec("PRAGMA journal_mode = WAL");
    migrateCustomerConstraints(database);
  } catch (error) {
    database.close();
    throw error;
  }
  return {
    database,
    customerRepository: new SqliteCustomerRepository(database),
    recipeRepository: new SqliteRecipeRepository(database),
    close: () => database.close(),
  };
}
