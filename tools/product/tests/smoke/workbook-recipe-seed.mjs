import assert from "node:assert/strict";
import { access, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";

import { runSeedCommand } from "../../../../apps/backend/dist/seed.js";
import { openDatabase } from "../../../../apps/backend/dist/sqlite/open-database.js";
import { SqliteRecipeSeedStore } from "../../../../apps/backend/dist/sqlite/recipe-seed-store.js";
import { readRecipeSheet } from "../../../../apps/backend/dist/workbook/read-recipe-sheet.js";
import { readOrderSheet } from "../../../../apps/backend/dist/workbook/read-order-sheet.js";
import { readCustomerDaysSheet } from "../../../../apps/backend/dist/workbook/read-customer-days-sheet.js";
import { readInputSheet } from "../../../../apps/backend/dist/workbook/read-input-sheet.js";
import { readSettingsSheet } from "../../../../apps/backend/dist/workbook/read-settings-sheet.js";

const workbookPath = resolve(".local/seed/lodya-workbook.xlsx");
await access(workbookPath);

const temporaryDirectory = await mkdtemp(join(tmpdir(), "lodya-workbook-seed-"));
const databasePath = join(temporaryDirectory, "lodya.sqlite");

try {
  const output = [];
  const errors = [];
  const exitCode = await runSeedCommand(["--workbook", workbookPath, "--database", databasePath], {
    readRecipeSheet,
    readOrderSheet,
    readCustomerDaysSheet,
    readInputSheet,
    readSettingsSheet,
    openStore: async (path) => {
      const database = await openDatabase(path);
      return {
        store: new SqliteRecipeSeedStore(database),
        close: () => database.close(),
      };
    },
    writeOutput: (message) => output.push(message),
    writeError: (message) => errors.push(message),
  });
  assert.equal(exitCode, 0, errors.join("\n"));
  const summary = output.join("\n");
  assert.match(summary, /Workbook Recipe Seed: imported/);
  assert.match(summary, /Recipes: 355/);
  assert.match(summary, /Recipe Components: 1208/);
  assert.match(summary, /Setting Values: 13/);
  assert.match(summary, /Orders: 250/);
  assert.match(summary, /Order Lines: 622/);
  assert.match(summary, /Customers: 5/);
  assert.match(summary, /Assigned Meal Plan Days: 15/);
  assert.match(summary, /Menu Positions: 55/);
  assert.match(summary, /Menu Assignments: 158/);
  assert.match(summary, /Missing Recipe Warnings: 58/);
  assert.match(summary, /Errors: 0/);

  const database = new DatabaseSync(databasePath, { readOnly: true });
  try {
    assert.equal(database.prepare("SELECT COUNT(*) AS count FROM recipes").get().count, 355);
    assert.equal(
      database.prepare("SELECT COUNT(*) AS count FROM recipe_components").get().count,
      1208,
    );
    assert.equal(
      database.prepare("SELECT COUNT(*) AS count FROM editable_settings").get().count,
      1,
    );
    assert.equal(database.prepare("SELECT COUNT(*) AS count FROM setting_skus").get().count, 11);
    assert.equal(database.prepare("SELECT COUNT(*) AS count FROM orders").get().count, 250);
    assert.equal(database.prepare("SELECT COUNT(*) AS count FROM order_lines").get().count, 622);
    assert.equal(database.prepare("SELECT COUNT(*) AS count FROM customers").get().count, 5);
    assert.equal(database.prepare("SELECT COUNT(*) AS count FROM menu_positions").get().count, 55);
    assert.equal(
      database.prepare("SELECT COUNT(*) AS count FROM menu_assignments").get().count,
      158,
    );
    assert.deepEqual(database.prepare("PRAGMA foreign_key_check").all(), []);
  } finally {
    database.close();
  }

  process.stdout.write("Private Workbook Recipe Seed conformance passed.\n");
} finally {
  await rm(temporaryDirectory, { recursive: true, force: true });
}
