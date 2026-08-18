import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";

import { openSqliteRecipeStore } from "@lodya/adapters";

import { recipeApiConfiguration } from "../runtime-config.js";
import { seedRecipeCatalog } from "./recipe-seed.js";

const SEED_URL = new URL(
  "../../../../fixtures/development/recipe-catalog-v1.json",
  import.meta.url,
);

async function main(): Promise<void> {
  const fixture: unknown = JSON.parse(await readFile(SEED_URL, "utf8"));
  const store = openSqliteRecipeStore(recipeApiConfiguration().databasePath);
  try {
    const result = await seedRecipeCatalog(store.repository, fixture);
    process.stdout.write(`${JSON.stringify(result)}\n`);
  } finally {
    store.close();
  }
}

const entryPath = process.argv[1];
if (entryPath !== undefined && import.meta.url === pathToFileURL(entryPath).href) {
  main().catch((error: unknown) => {
    const message = error instanceof Error ? error.message : String(error);
    process.stderr.write(`Recipe seed failed: ${message}\n`);
    process.exitCode = 1;
  });
}
