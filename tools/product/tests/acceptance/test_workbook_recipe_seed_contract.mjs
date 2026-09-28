import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const readJson = async (path) => JSON.parse(await readFile(path, "utf8"));

test("the Workbook Recipe Seed keeps the workbook outside the production runtime", async () => {
  const [rootPackage, backendPackage, localRuntime, production, gitignore] = await Promise.all([
    readJson("package.json"),
    readJson("apps/backend/package.json"),
    readFile("apps/backend/src/local-runtime.ts", "utf8"),
    readFile("apps/backend/src/production.ts", "utf8"),
    readFile(".gitignore", "utf8"),
  ]);

  assert.match(rootPackage.scripts["seed:workbook"], /@lodya\/backend/);
  assert.equal(backendPackage.dependencies["read-excel-file"], "9.3.10");
  assert.doesNotMatch(localRuntime, /read-excel-file|workbook|\.xlsx/i);
  assert.doesNotMatch(production, /read-excel-file|workbook|\.xlsx/i);
  assert.match(gitignore, /^\.local\/?$/m);
});

test("the Workbook Recipe Seed has explicit Core and Backend boundaries", async () => {
  const [coreIndex, backendSeed, recipeSheet, recipeStore] = await Promise.all([
    readFile("packages/core/src/index.ts", "utf8"),
    readFile("apps/backend/src/seed.ts", "utf8"),
    readFile("apps/backend/src/workbook/recipe-sheet.ts", "utf8"),
    readFile("apps/backend/src/sqlite/recipe-seed-store.ts", "utf8"),
  ]);

  assert.match(coreIndex, /recipe-seed\.js/);
  assert.match(backendSeed, /readRecipeSheet/);
  assert.match(backendSeed, /SqliteRecipeSeedStore/);
  assert.match(recipeSheet, /RecipeSeedSourceRow/);
  assert.match(recipeStore, /implements RecipeSeedStore/);
});
