import { readFile } from "node:fs/promises";

import { openSqliteRecipeStore } from "@lodya/adapters";
import { describe, expect, it } from "vitest";

import { RecipeSeedError, seedRecipeCatalog } from "./recipe-seed.js";

const SEED_URL = new URL(
  "../../../../fixtures/development/recipe-catalog-v1.json",
  import.meta.url,
);

async function fixture(): Promise<unknown> {
  return JSON.parse(await readFile(SEED_URL, "utf8"));
}

describe("Recipe development seed", () => {
  it("inserts 100 Recipes and is idempotent", async () => {
    const store = openSqliteRecipeStore(":memory:");
    const value = await fixture();
    expect(await seedRecipeCatalog(store.repository, value)).toEqual({
      inserted: 100,
      unchanged: 0,
    });
    expect(await store.repository.list()).toHaveLength(100);
    expect(await seedRecipeCatalog(store.repository, value)).toEqual({
      inserted: 0,
      unchanged: 100,
    });
    store.close();
  });

  it("rejects conflicting stored data before adding missing Recipes", async () => {
    const store = openSqliteRecipeStore(":memory:");
    const value = await fixture();
    await seedRecipeCatalog(store.repository, value);
    const [first] = await store.repository.list();
    if (first === undefined) throw new Error("seed is empty");
    await store.repository.replace({ ...first, name: "Changed" });
    await expect(seedRecipeCatalog(store.repository, value)).rejects.toEqual(
      new RecipeSeedError(
        "SEED_RECIPE_CONFLICT",
        `Development seed conflicts with Recipe "${first.id}".`,
      ),
    );
    store.close();
  });

  it.each([
    [null, "Development seed must be an object."],
    [{}, "Development seed fields do not match schema version 1."],
    [
      {
        generator_version: "wrong",
        recipes: [],
        records_sha256: "0".repeat(64),
        schema_version: 1,
      },
      "Development seed version is not supported.",
    ],
    [
      {
        generator_version: "recipe-catalog-seed-v2",
        recipes: [],
        records_sha256: "bad",
        schema_version: 1,
      },
      "Development seed records_sha256 is invalid.",
    ],
    [
      {
        generator_version: "recipe-catalog-seed-v2",
        recipes: null,
        records_sha256: "0".repeat(64),
        schema_version: 1,
      },
      "Development seed recipes must be an array.",
    ],
    [
      {
        generator_version: "recipe-catalog-seed-v2",
        recipes: [],
        records_sha256: "0".repeat(64),
        schema_version: 1,
      },
      "Development seed records_sha256 does not match its Recipes.",
    ],
  ])("rejects an invalid fixture", async (value, message) => {
    const store = openSqliteRecipeStore(":memory:");
    await expect(seedRecipeCatalog(store.repository, value)).rejects.toEqual(
      new RecipeSeedError("INVALID_SEED_FIXTURE", message),
    );
    store.close();
  });

  it("keeps the development fixture outside the production server import graph", async () => {
    for (const source of ["../index.ts", "../recipe-api.ts", "../recipe-http.ts"]) {
      expect(await readFile(new URL(source, import.meta.url), "utf8")).not.toContain(
        "fixtures/development",
      );
    }
  });
});
