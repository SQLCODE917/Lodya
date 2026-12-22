import {
  CustomerSeedValidationError,
  MenuPositionSeedValidationError,
  OrderSeedValidationError,
  RecipeSeedValidationError,
  WorkbookSettingsValidationError,
  seedWorkbook,
  type EditableSettings,
  type CustomerDaysSourceRow,
  type MenuPositionSourceRow,
  type OrderSourceRow,
  type RecipeSeedSourceRow,
  type SettingsDiagnostic,
  type WorkbookSeedReport,
  type WorkbookSeedStore,
} from "@lodya/core";
import { DEFAULT_DATABASE_PATH } from "./runtime-config.js";
import { fileURLToPath, pathToFileURL } from "node:url";

import { openSeedDatabase } from "./sqlite/open-database.js";
import {
  RecipeSeedAlreadyInitializedError,
  SqliteRecipeSeedStore,
} from "./sqlite/recipe-seed-store.js";
import { readRecipeSheet } from "./workbook/read-recipe-sheet.js";
import { readCustomerDaysSheet } from "./workbook/read-customer-days-sheet.js";
import { readInputSheet } from "./workbook/read-input-sheet.js";
import { readOrderSheet } from "./workbook/read-order-sheet.js";
import { readSettingsSheet } from "./workbook/read-settings-sheet.js";
import { WorkbookRecipeSheetError } from "./workbook/recipe-sheet.js";
import { WorkbookCustomerDaysSheetError } from "./workbook/customer-days-sheet.js";
import { WorkbookInputSheetError } from "./workbook/input-sheet.js";
import { WorkbookOrderSheetError } from "./workbook/order-sheet.js";
import { WorkbookSettingsSheetError } from "./workbook/settings-sheet.js";

export const DEFAULT_WORKBOOK_PATH = fileURLToPath(
  new URL("../../../.local/seed/lodya-workbook.xlsx", import.meta.url),
);
export { DEFAULT_DATABASE_PATH };

type OpenedSeedStore = Readonly<{
  store: WorkbookSeedStore;
  close(): void;
}>;

export type SeedCommandDependencies = Readonly<{
  readRecipeSheet(path: string): Promise<readonly RecipeSeedSourceRow[]>;
  readSettingsSheet(path: string): Promise<EditableSettings>;
  readOrderSheet(path: string): Promise<readonly OrderSourceRow[]>;
  readCustomerDaysSheet(path: string): Promise<readonly CustomerDaysSourceRow[]>;
  readInputSheet(path: string): Promise<readonly MenuPositionSourceRow[]>;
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
  let databasePath = process.env.LODYA_DATABASE_PATH ?? DEFAULT_DATABASE_PATH;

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

function formatDiagnostic(diagnostic: WorkbookSeedReport["diagnostics"][number]): string {
  return `${diagnostic.severity.toUpperCase()} ${diagnostic.code} ${diagnostic.sheet}!${diagnostic.cell}: ${diagnostic.message}`;
}

function formatSummary(status: "imported" | "rejected", report: WorkbookSeedReport): string {
  return [
    `Workbook Recipe Seed: ${status}`,
    `Recipes: ${report.recipeCount}`,
    `Recipe Components: ${report.componentCount}`,
    `Setting Values: ${report.settingValueCount}`,
    `Orders: ${report.orderCount}`,
    `Order Lines: ${report.orderLineCount}`,
    `Customers: ${report.customerCount}`,
    `Assigned Meal Plan Days: ${report.assignedMealPlanDayCount}`,
    `Menu Positions: ${report.menuPositionCount}`,
    `Menu Assignments: ${report.menuAssignmentCount}`,
    `Missing Recipe Warnings: ${report.missingRecipeWarningCount}`,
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
    "Setting Values: 0",
    "Orders: 0",
    "Order Lines: 0",
    "Customers: 0",
    "Assigned Meal Plan Days: 0",
    "Menu Positions: 0",
    "Menu Assignments: 0",
    "Missing Recipe Warnings: 0",
    "Warnings: 0",
    "Errors: 1",
    message,
  ].join("\n");
}

async function defaultOpenStore(path: string): Promise<OpenedSeedStore> {
  const database = await openSeedDatabase(path);
  return {
    store: new SqliteRecipeSeedStore(database),
    close: () => database.close(),
  };
}

const DEFAULT_DEPENDENCIES: SeedCommandDependencies = {
  readRecipeSheet,
  readSettingsSheet,
  readOrderSheet,
  readCustomerDaysSheet,
  readInputSheet,
  openStore: defaultOpenStore,
  writeOutput: (message) => process.stdout.write(`${message}\n`),
  writeError: (message) => process.stderr.write(`${message}\n`),
};

function rejectedReport(diagnostics: WorkbookSeedReport["diagnostics"]): WorkbookSeedReport {
  return {
    recipeCount: 0,
    componentCount: 0,
    settingValueCount: 0,
    orderCount: 0,
    orderLineCount: 0,
    customerCount: 0,
    assignedMealPlanDayCount: 0,
    menuPositionCount: 0,
    menuAssignmentCount: 0,
    missingRecipeWarningCount: diagnostics.filter(({ code }) => code === "MISSING_RECIPE").length,
    warningCount: diagnostics.filter(({ severity }) => severity === "warning").length,
    errorCount: diagnostics.filter(({ severity }) => severity === "error").length,
    diagnostics,
  };
}

function settingsCell(diagnostic: SettingsDiagnostic): string {
  if (diagnostic.field === "planningDateFrom") return "D2";
  if (diagnostic.field === "planningDateTo") return "D3";
  const column =
    diagnostic.field === "freeTastingSkus"
      ? "A"
      : diagnostic.field === "oneDayTastingSkus"
        ? "B"
        : "C";
  return `${column}${(diagnostic.index ?? 0) + 2}`;
}

export async function runSeedCommand(
  argv: readonly string[],
  dependencies: SeedCommandDependencies = DEFAULT_DEPENDENCIES,
): Promise<number> {
  let openedStore: OpenedSeedStore | undefined;
  try {
    const { workbookPath, databasePath } = parseArguments(argv);
    const [sourceRows, settings, orderRows, customerRows, menuRows] = await Promise.all([
      dependencies.readRecipeSheet(workbookPath),
      dependencies.readSettingsSheet(workbookPath),
      dependencies.readOrderSheet(workbookPath),
      dependencies.readCustomerDaysSheet(workbookPath),
      dependencies.readInputSheet(workbookPath),
    ]);
    openedStore = await dependencies.openStore(databasePath);
    const report = await seedWorkbook(
      sourceRows,
      settings,
      orderRows,
      customerRows,
      menuRows,
      openedStore.store,
    );
    dependencies.writeOutput(formatSummary("imported", report));
    return 0;
  } catch (error) {
    if (error instanceof RecipeSeedValidationError) {
      dependencies.writeError(formatSummary("rejected", rejectedReport(error.diagnostics)));
      return 1;
    }
    if (error instanceof WorkbookSettingsValidationError) {
      const details = error.diagnostics.map(
        (diagnostic) =>
          `ERROR ${diagnostic.code} Enum!${settingsCell(diagnostic)}: ${diagnostic.message}`,
      );
      dependencies.writeError(
        [
          "Workbook Recipe Seed: rejected",
          "Recipes: 0",
          "Recipe Components: 0",
          "Setting Values: 0",
          "Warnings: 0",
          `Errors: ${details.length}`,
          ...details,
        ].join("\n"),
      );
      return 1;
    }
    if (error instanceof OrderSeedValidationError) {
      const details = error.diagnostics.map(
        (diagnostic) => `ERROR ${diagnostic.code} Orders!${diagnostic.cell}: ${diagnostic.message}`,
      );
      dependencies.writeError(
        [
          "Workbook Recipe Seed: rejected",
          "Recipes: 0",
          "Recipe Components: 0",
          "Setting Values: 0",
          "Orders: 0",
          "Order Lines: 0",
          "Warnings: 0",
          `Errors: ${details.length}`,
          ...details,
        ].join("\n"),
      );
      return 1;
    }
    if (error instanceof CustomerSeedValidationError) {
      const details = error.diagnostics.map(
        (diagnostic) => `ERROR ${diagnostic.code} CustomerDays: ${diagnostic.message}`,
      );
      dependencies.writeError(
        [
          ...formatFailure(details[0] ?? "ERROR CUSTOMER_SEED_INVALID").split("\n"),
          ...details.slice(1),
        ].join("\n"),
      );
      return 1;
    }
    if (error instanceof MenuPositionSeedValidationError) {
      dependencies.writeError(formatSummary("rejected", rejectedReport(error.diagnostics)));
      return 1;
    }
    if (error instanceof WorkbookRecipeSheetError) {
      dependencies.writeError(
        formatFailure(`ERROR ${error.code} ${error.sheet}!${error.cell}: ${error.message}`),
      );
      return 1;
    }
    if (error instanceof WorkbookSettingsSheetError) {
      dependencies.writeError(
        formatFailure(`ERROR ${error.code} ${error.sheet}!${error.cell}: ${error.message}`),
      );
      return 1;
    }
    if (error instanceof WorkbookOrderSheetError) {
      dependencies.writeError(
        formatFailure(`ERROR ${error.code} ${error.sheet}!${error.cell}: ${error.message}`),
      );
      return 1;
    }
    if (error instanceof WorkbookCustomerDaysSheetError) {
      dependencies.writeError(
        formatFailure(`ERROR ${error.code} ${error.sheet}!${error.cell}: ${error.message}`),
      );
      return 1;
    }
    if (error instanceof WorkbookInputSheetError) {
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
