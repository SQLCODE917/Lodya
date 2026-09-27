import { createHash } from "node:crypto";

import { parseCreateRecipeRequest } from "@lodya/api-contracts";
import type { RecipeRepository } from "@lodya/application";
import { type Recipe, validateRecipe } from "@lodya/domain";

import { recipeJsonToCandidate, recipeToJson } from "../recipe-mapping.js";

export type RecipeSeedResult = Readonly<{ inserted: number; unchanged: number }>;

export class RecipeSeedError extends Error {
  constructor(
    readonly code: "INVALID_SEED_FIXTURE" | "SEED_RECIPE_CONFLICT",
    message: string,
  ) {
    super(message);
    this.name = "RecipeSeedError";
  }
}

export async function seedRecipeCatalog(
  repository: RecipeRepository,
  fixture: unknown,
): Promise<RecipeSeedResult> {
  const recipes = parseSeedFixture(fixture);
  const existing = new Map((await repository.list()).map((recipe) => [recipe.id, recipe]));
  let unchanged = 0;

  for (const recipe of recipes) {
    const current = existing.get(recipe.id);
    if (current === undefined) continue;
    if (!sameRecipe(current, recipe)) {
      throw new RecipeSeedError(
        "SEED_RECIPE_CONFLICT",
        `Development seed conflicts with Recipe "${recipe.id}".`,
      );
    }
    unchanged += 1;
  }

  let inserted = 0;
  for (const recipe of recipes) {
    if (existing.has(recipe.id)) continue;
    const result = await repository.insert(recipe);
    if (result.kind === "conflict") {
      throw new RecipeSeedError(
        "SEED_RECIPE_CONFLICT",
        `Development seed conflicts with Recipe "${recipe.id}".`,
      );
    }
    inserted += 1;
  }
  return { inserted, unchanged };
}

function parseSeedFixture(value: unknown): readonly Recipe[] {
  if (!isRecord(value)) throw invalidFixture("Development seed must be an object.");
  const fields = Object.keys(value).sort();
  if (
    fields.join(",") !==
    ["generator_version", "recipes", "records_sha256", "schema_version"].join(",")
  ) {
    throw invalidFixture("Development seed fields do not match schema version 1.");
  }
  if (value.schema_version !== 1 || value.generator_version !== "recipe-catalog-seed-v2") {
    throw invalidFixture("Development seed version is not supported.");
  }
  if (!Array.isArray(value.recipes))
    throw invalidFixture("Development seed recipes must be an array.");
  if (typeof value.records_sha256 !== "string" || !/^[0-9a-f]{64}$/.test(value.records_sha256)) {
    throw invalidFixture("Development seed records_sha256 is invalid.");
  }
  const recordsSha256 = createHash("sha256")
    .update(Buffer.from(JSON.stringify(value.recipes)))
    .digest("hex");
  if (value.records_sha256 !== recordsSha256) {
    throw invalidFixture("Development seed records_sha256 does not match its Recipes.");
  }

  const recipes: Recipe[] = [];
  for (const [index, candidate] of value.recipes.entries()) {
    const contract = parseCreateRecipeRequest(candidate);
    if (contract.kind === "invalid") {
      throw invalidFixture(`Development seed Recipe ${index} violates the API contract.`);
    }
    const validation = validateRecipe(recipeJsonToCandidate(contract.value));
    if (validation.kind === "invalid") {
      throw invalidFixture(`Development seed Recipe ${index} violates Domain rules.`);
    }
    recipes.push(validation.recipe);
  }
  if (new Set(recipes.map(({ id }) => id)).size !== recipes.length) {
    throw invalidFixture("Development seed Recipe identifiers must be unique.");
  }
  return recipes;
}

function sameRecipe(left: Recipe, right: Recipe): boolean {
  return JSON.stringify(recipeToJson(left)) === JSON.stringify(recipeToJson(right));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function invalidFixture(message: string): RecipeSeedError {
  return new RecipeSeedError("INVALID_SEED_FIXTURE", message);
}
