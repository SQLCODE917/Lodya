import {
  RecipeSeedValidationError,
  seedRecipeCatalog,
  type RecipeSeedReport,
  type RecipeSeedSourceRow,
  type RecipeSeedStore,
  type SeedDiagnostic,
} from "@lodya/core";
import { pathToFileURL } from "node:url";

import { openDatabase } from "./sqlite/open-database.js";
import {
  RecipeSeedAlreadyInitializedError,
  SqliteRecipeSeedStore,
} from "./sqlite/recipe-seed-store.js";
import { readRecipeSheet } from "./workbook/read-recipe-sheet.js";
import { WorkbookRecipeSheetError } from "./workbook/recipe-sheet.js";

export const DEFAULT_WORKBOOK_PATH = ".local/seed/lodya-workbook.xlsx";
export const DEFAULT_DATABASE_PATH = ".local/lodya.sqlite";

type OpenedSeedStore = Readonly<{
  store: RecipeSeedStore;
  close(): void;
}>;

export type SeedCommandDependencies = Readonly<{
  readRecipeSheet(path: string): Promise<readonly RecipeSeedSourceRow[]>;
  openStore(path: string): Promise<OpenedSeedStore>;
  writeOutput(message: string): void;
  writeError(message: string): void;
}>;

class SeedArgumentsError extends Error {
  readonly code = "SEED_ARGUMENTS_INVALID";

  constructor(message: string) {
    super(message);
    this.name = "SeedArgumentsError";
  }
}

function parseArguments(argv: readonly string[]): Readonly<{
  workbookPath: string;
  databasePath: string;
}> {
  let workbookPath = DEFAULT_WORKBOOK_PATH;
  let databasePath = DEFAULT_DATABASE_PATH;

  for (let index = 0; index < argv.length; index += 1) {
    const option = argv[index];
    if (option !== "--workbook" && option !== "--database") {
      throw new SeedArgumentsError(`Unknown Workbook Seed option "${option}".`);
    }
    const value = argv[index + 1];
    if (value === undefined || value.startsWith("--")) {
      throw new SeedArgumentsError(`Workbook Seed option "${option}" requires a path.`);
    }
    if (option === "--workbook") workbookPath = value;
    else databasePath = value;
    index += 1;
  }
  return { workbookPath, databasePath };
}

function formatDiagnostic(diagnostic: SeedDiagnostic): string {
  return `${diagnostic.severity.toUpperCase()} ${diagnostic.code} ${diagnostic.sheet}!${diagnostic.cell}: ${diagnostic.message}`;
}

function formatSummary(status: "imported" | "rejected", report: RecipeSeedReport): string {
  return [
    `Workbook Recipe Seed: ${status}`,
    `Recipes: ${report.recipeCount}`,
    `Recipe Components: ${report.componentCount}`,
    `Warnings: ${report.warningCount}`,
    `Errors: ${report.errorCount}`,
    ...report.diagnostics.map(formatDiagnostic),
  ].join("\n");
}

function formatFailure(message: string): string {
  return [
    "Workbook Recipe Seed: rejected",
    "Recipes: 0",
    "Recipe Components: 0",
    "Warnings: 0",
    "Errors: 1",
    message,
  ].join("\n");
}

async function defaultOpenStore(path: string): Promise<OpenedSeedStore> {
  const database = await openDatabase(path);
  return {
    store: new SqliteRecipeSeedStore(database),
    close: () => database.close(),
  };
}

const DEFAULT_DEPENDENCIES: SeedCommandDependencies = {
  readRecipeSheet,
  openStore: defaultOpenStore,
  writeOutput: (message) => process.stdout.write(`${message}\n`),
  writeError: (message) => process.stderr.write(`${message}\n`),
};

function rejectedReport(diagnostics: readonly SeedDiagnostic[]): RecipeSeedReport {
  return {
    recipeCount: 0,
    componentCount: 0,
    warningCount: diagnostics.filter(({ severity }) => severity === "warning").length,
    errorCount: diagnostics.filter(({ severity }) => severity === "error").length,
    diagnostics,
  };
}

export async function runSeedCommand(
  argv: readonly string[],
  dependencies: SeedCommandDependencies = DEFAULT_DEPENDENCIES,
): Promise<number> {
  let openedStore: OpenedSeedStore | undefined;
  try {
    const { workbookPath, databasePath } = parseArguments(argv);
    const sourceRows = await dependencies.readRecipeSheet(workbookPath);
    openedStore = await dependencies.openStore(databasePath);
    const report = await seedRecipeCatalog(sourceRows, openedStore.store);
    dependencies.writeOutput(formatSummary("imported", report));
    return 0;
  } catch (error) {
    if (error instanceof RecipeSeedValidationError) {
      dependencies.writeError(formatSummary("rejected", rejectedReport(error.diagnostics)));
      return 1;
    }
    if (error instanceof WorkbookRecipeSheetError) {
      dependencies.writeError(
        formatFailure(`ERROR ${error.code} ${error.sheet}!${error.cell}: ${error.message}`),
      );
      return 1;
    }
    if (error instanceof SeedArgumentsError || error instanceof RecipeSeedAlreadyInitializedError) {
      dependencies.writeError(formatFailure(`ERROR ${error.code}: ${error.message}`));
      return 1;
    }
    dependencies.writeError(
      formatFailure("ERROR SEED_FAILED: Unable to initialize the Recipe catalog."),
    );
    return 1;
  } finally {
    openedStore?.close();
  }
}

/* v8 ignore next 4 -- exercised by the private built-command conformance check. */
if (process.argv[1] !== undefined && pathToFileURL(process.argv[1]).href === import.meta.url) {
  process.exitCode = await runSeedCommand(process.argv.slice(2));
}
