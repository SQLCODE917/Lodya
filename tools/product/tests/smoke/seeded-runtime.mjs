import { access, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { startLodyaRuntime } from "../../../../apps/backend/dist/local-runtime.js";
import { runSeedCommand } from "../../../../apps/backend/dist/seed.js";
import { openDatabase } from "../../../../apps/backend/dist/sqlite/open-database.js";
import { SqliteRecipeSeedStore } from "../../../../apps/backend/dist/sqlite/recipe-seed-store.js";
import { readCustomerDaysSheet } from "../../../../apps/backend/dist/workbook/read-customer-days-sheet.js";
import { readInputSheet } from "../../../../apps/backend/dist/workbook/read-input-sheet.js";
import { readOrderSheet } from "../../../../apps/backend/dist/workbook/read-order-sheet.js";
import { readRecipeSheet } from "../../../../apps/backend/dist/workbook/read-recipe-sheet.js";
import { readSettingsSheet } from "../../../../apps/backend/dist/workbook/read-settings-sheet.js";

export async function createWorkbookRuntime() {
  const workbook = resolve(".local/seed/lodya-workbook.xlsx");
  await access(workbook);
  const directory = await mkdtemp(join(tmpdir(), "lodya-inline-workbook-"));
  const databasePath = join(directory, "lodya.sqlite");
  let runtime;
  const start = () => startLodyaRuntime({ databasePath, port: 0 });
  try {
    const exitCode = await runSeedCommand(["--workbook", workbook, "--database", databasePath], {
      readRecipeSheet,
      readOrderSheet,
      readCustomerDaysSheet,
      readInputSheet,
      readSettingsSheet,
      openStore: async (path) => {
        const database = await openDatabase(path);
        return { store: new SqliteRecipeSeedStore(database), close: () => database.close() };
      },
      writeOutput: () => undefined,
      writeError: () => undefined,
    });
    if (exitCode !== 0)
      throw new Error("The private Workbook could not seed the temporary runtime.");
    runtime = await start();
    return {
      get origin() {
        return runtime.origin;
      },
      async restart() {
        await runtime.close();
        runtime = await start();
      },
      async close() {
        try {
          await runtime.close();
        } finally {
          await rm(directory, { recursive: true, force: true });
        }
      },
    };
  } catch (error) {
    if (runtime !== undefined) await runtime.close();
    await rm(directory, { recursive: true, force: true });
    throw error;
  }
}

export { exchange } from "./contract-http.mjs";
