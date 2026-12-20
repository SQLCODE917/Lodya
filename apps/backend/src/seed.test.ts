import { resolve } from "node:path";
import { lodyaRuntimeConfiguration } from "./runtime-config.js";
import type {
  CustomerDaysSourceRow,
  EditableSettings,
  MenuPositionSourceRow,
  RecipeSeedSourceRow,
  WorkbookSeedStore,
} from "@lodya/core";
import { describe, expect, it, vi } from "vitest";

import { RecipeSeedAlreadyInitializedError } from "./sqlite/recipe-seed-store.js";
import {
  DEFAULT_DATABASE_PATH,
  DEFAULT_WORKBOOK_PATH,
  runSeedCommand,
  type SeedCommandDependencies,
} from "./seed.js";
import { WorkbookRecipeSheetError } from "./workbook/recipe-sheet.js";
import { WorkbookCustomerDaysSheetError } from "./workbook/customer-days-sheet.js";
import { WorkbookInputSheetError } from "./workbook/input-sheet.js";
import { WorkbookSettingsSheetError } from "./workbook/settings-sheet.js";

const VALID_ROW: RecipeSeedSourceRow = {
  sourceRow: 2,
  chineseDishName: "粥",
  rawIngredient: "米",
  rawAmount: null,
  cookedIngredient: null,
  cookedAmount: null,
  chineseNote: null,
  englishDishName: null,
  englishRawIngredient: "Rice",
  englishAmount: null,
  englishNote: null,
};

const VALID_SETTINGS: EditableSettings = {
  freeTastingSkus: ["FREE"],
  oneDayTastingSkus: ["ONE-DAY"],
  healthyMealSkus: ["HEALTHY"],
  planningDateFrom: "2026-01-01",
  planningDateTo: "2026-01-07",
};

const VALID_CUSTOMER: CustomerDaysSourceRow = {
  sourceRow: 2,
  displayName: "Customer",
  days: {
    monday: 1,
    tuesday: null,
    wednesday: 3,
    thursday: null,
    friday: null,
    saturday: null,
    sunday: null,
    nextMonday: null,
  },
};

const VALID_MENU: MenuPositionSourceRow = {
  sourceRow: 2,
  customerDisplayName: "Customer",
  displayGroup: 1,
  dishes: {
    monday: "粥",
    tuesday: "Missing",
    wednesday: null,
    thursday: null,
    friday: null,
    saturday: null,
    sunday: null,
    nextMonday: null,
  },
};

function dependencies(overrides: Partial<SeedCommandDependencies> = {}) {
  const output: string[] = [];
  const errors: string[] = [];
  const close = vi.fn();
  const initialize = vi.fn<WorkbookSeedStore["initialize"]>();
  const readRecipeSheet = vi.fn(async () => [VALID_ROW]);
  const readSettingsSheet = vi.fn(async () => VALID_SETTINGS);
  const readOrderSheet = vi.fn(async () => []);
  const readCustomerDaysSheet = vi.fn(async () => [VALID_CUSTOMER]);
  const readInputSheet = vi.fn(async () => [VALID_MENU]);
  const openStore = vi.fn(async () => ({ store: { initialize }, close }));
  const value: SeedCommandDependencies = {
    readRecipeSheet,
    readSettingsSheet,
    readOrderSheet,
    readCustomerDaysSheet,
    readInputSheet,
    openStore,
    writeOutput: (message) => output.push(message),
    writeError: (message) => errors.push(message),
    ...overrides,
  };
  return {
    value,
    output,
    errors,
    close,
    initialize,
    readRecipeSheet,
    readSettingsSheet,
    readOrderSheet,
    readCustomerDaysSheet,
    readInputSheet,
    openStore,
  };
}

describe("runSeedCommand", () => {
  it("uses default paths and prints the import summary and warnings", async () => {
    const fake = dependencies();

    const exitCode = await runSeedCommand([], fake.value);

    expect(exitCode).toBe(0);
    expect(fake.readRecipeSheet).toHaveBeenCalledWith(DEFAULT_WORKBOOK_PATH);
    expect(fake.readSettingsSheet).toHaveBeenCalledWith(DEFAULT_WORKBOOK_PATH);
    expect(fake.readOrderSheet).toHaveBeenCalledWith(DEFAULT_WORKBOOK_PATH);
    expect(fake.readCustomerDaysSheet).toHaveBeenCalledWith(DEFAULT_WORKBOOK_PATH);
    expect(fake.readInputSheet).toHaveBeenCalledWith(DEFAULT_WORKBOOK_PATH);
    expect(fake.openStore).toHaveBeenCalledWith(DEFAULT_DATABASE_PATH);
    expect(fake.initialize).toHaveBeenCalledOnce();
    expect(fake.close).toHaveBeenCalledOnce();
    expect(fake.errors).toEqual([]);
    expect(fake.output.join("\n")).toContain("Workbook Recipe Seed: imported");
    expect(fake.output.join("\n")).toContain("Recipes: 1");
    expect(fake.output.join("\n")).toContain("Recipe Components: 1");
    expect(fake.output.join("\n")).toContain("Setting Values: 5");
    expect(fake.output.join("\n")).toContain("Customers: 1");
    expect(fake.output.join("\n")).toContain("Assigned Meal Plan Days: 2");
    expect(fake.output.join("\n")).toContain("Menu Positions: 1");
    expect(fake.output.join("\n")).toContain("Menu Assignments: 2");
    expect(fake.output.join("\n")).toContain("Missing Recipe Warnings: 1");
    expect(fake.output.join("\n")).toContain("Warnings: 2");
    expect(fake.output.join("\n")).toContain("WARNING MISSING_ENGLISH_NAME Recipes!G2");
  });

  it("uses explicit Workbook and database paths", async () => {
    const fake = dependencies();

    expect(
      await runSeedCommand(
        ["--workbook", "/private/recipes.xlsx", "--database", "/tmp/lodya.sqlite"],
        fake.value,
      ),
    ).toBe(0);
    expect(fake.readRecipeSheet).toHaveBeenCalledWith("/private/recipes.xlsx");
    expect(fake.openStore).toHaveBeenCalledWith("/tmp/lodya.sqlite");
  });

  it.each([
    [["--unknown", "value"], 'Unknown Workbook Seed option "--unknown".'],
    [["--workbook"], 'Workbook Seed option "--workbook" requires a path.'],
    [
      ["--database", "--workbook", "book.xlsx"],
      'Workbook Seed option "--database" requires a path.',
    ],
  ])("rejects invalid arguments %#", async (argv, message) => {
    const fake = dependencies();

    expect(await runSeedCommand(argv, fake.value)).toBe(1);
    expect(fake.errors).toHaveLength(1);
    expect(fake.errors[0]).toContain("Workbook Recipe Seed: rejected");
    expect(fake.errors[0]).toContain("Errors: 1");
    expect(fake.errors[0]).toContain(message);
    expect(fake.readRecipeSheet).not.toHaveBeenCalled();
    expect(fake.readSettingsSheet).not.toHaveBeenCalled();
    expect(fake.readCustomerDaysSheet).not.toHaveBeenCalled();
    expect(fake.readInputSheet).not.toHaveBeenCalled();
    expect(fake.openStore).not.toHaveBeenCalled();
  });

  it("prints every validation diagnostic and closes SQLite", async () => {
    const fake = dependencies({
      readRecipeSheet: async () => [{ ...VALID_ROW, chineseDishName: null, rawIngredient: "Rice" }],
    });

    expect(await runSeedCommand([], fake.value)).toBe(1);
    expect(fake.initialize).not.toHaveBeenCalled();
    expect(fake.close).toHaveBeenCalledOnce();
    expect(fake.errors.join("\n")).toContain("Workbook Recipe Seed: rejected");
    expect(fake.errors.join("\n")).toContain("Errors: 1");
    expect(fake.errors.join("\n")).toContain("ERROR RECIPE_NAME_REQUIRED Recipes!A2");
  });

  it("reports a Workbook cell failure without opening SQLite", async () => {
    const fake = dependencies({
      readRecipeSheet: async () => {
        throw new WorkbookRecipeSheetError("C1", "Wrong header.");
      },
    });

    expect(await runSeedCommand([], fake.value)).toBe(1);
    expect(fake.openStore).not.toHaveBeenCalled();
    expect(fake.errors).toHaveLength(1);
    expect(fake.errors[0]).toContain("Errors: 1");
    expect(fake.errors[0]).toContain(
      "ERROR WORKBOOK_RECIPE_SHEET_INVALID Recipes!C1: Wrong header.",
    );
  });

  it("reports an Enum cell failure without opening SQLite", async () => {
    const fake = dependencies({
      readSettingsSheet: async () => {
        throw new WorkbookSettingsSheetError("D2", "Invalid date.");
      },
    });

    expect(await runSeedCommand([], fake.value)).toBe(1);
    expect(fake.openStore).not.toHaveBeenCalled();
    expect(fake.errors.join("\n")).toContain(
      "ERROR WORKBOOK_SETTINGS_SHEET_INVALID Enum!D2: Invalid date.",
    );
  });

  it("reports Core settings diagnostics and closes SQLite before any write", async () => {
    const fake = dependencies({
      readSettingsSheet: async () => ({
        ...VALID_SETTINGS,
        planningDateFrom: "2026-02-02",
        planningDateTo: "2026-02-01",
      }),
    });

    expect(await runSeedCommand([], fake.value)).toBe(1);
    expect(fake.initialize).not.toHaveBeenCalled();
    expect(fake.close).toHaveBeenCalledOnce();
    expect(fake.errors.join("\n")).toContain("ERROR DATE_RANGE_INVALID Enum!D3");
  });

  it("reports an exact CustomerDays cell failure without opening SQLite", async () => {
    const fake = dependencies({
      readCustomerDaysSheet: async () => {
        throw new WorkbookCustomerDaysSheetError("C4", "Invalid Meal Plan Day.");
      },
    });

    expect(await runSeedCommand([], fake.value)).toBe(1);
    expect(fake.openStore).not.toHaveBeenCalled();
    expect(fake.errors.join("\n")).toContain(
      "ERROR WORKBOOK_CUSTOMER_DAYS_SHEET_INVALID CustomerDays!C4: Invalid Meal Plan Day.",
    );
  });

  it("reports Core Customer validation before any write", async () => {
    const fake = dependencies({
      readCustomerDaysSheet: async () => [
        { ...VALID_CUSTOMER, days: { ...VALID_CUSTOMER.days, monday: 0 } },
      ],
    });

    expect(await runSeedCommand([], fake.value)).toBe(1);
    expect(fake.initialize).not.toHaveBeenCalled();
    expect(fake.close).toHaveBeenCalledOnce();
    expect(fake.errors.join("\n")).toContain("ERROR CUSTOMER_INVALID CustomerDays");
  });

  it("reports an exact Input cell failure without opening SQLite", async () => {
    const fake = dependencies({
      readInputSheet: async () => {
        throw new WorkbookInputSheetError("J4", "Invalid Display Group.");
      },
    });

    expect(await runSeedCommand([], fake.value)).toBe(1);
    expect(fake.openStore).not.toHaveBeenCalled();
    expect(fake.errors.join("\n")).toContain(
      "ERROR WORKBOOK_INPUT_SHEET_INVALID Input!J4: Invalid Display Group.",
    );
  });

  it("reports Core Menu Position relationship errors before any write", async () => {
    const fake = dependencies({
      readInputSheet: async () => [{ ...VALID_MENU, customerDisplayName: "Absent" }],
    });

    expect(await runSeedCommand([], fake.value)).toBe(1);
    expect(fake.initialize).not.toHaveBeenCalled();
    expect(fake.close).toHaveBeenCalledOnce();
    expect(fake.errors.join("\n")).toContain("ERROR MISSING_CUSTOMER Input!A2");
  });

  it("reports repeat initialization without a stack trace and closes SQLite", async () => {
    const fake = dependencies();
    fake.initialize.mockImplementation(() => {
      throw new RecipeSeedAlreadyInitializedError();
    });

    expect(await runSeedCommand([], fake.value)).toBe(1);
    expect(fake.close).toHaveBeenCalledOnce();
    expect(fake.errors).toHaveLength(1);
    expect(fake.errors[0]).toContain("Errors: 1");
    expect(fake.errors[0]).toContain(
      "ERROR RECIPE_SEED_ALREADY_INITIALIZED: The Recipe catalog is already initialized.",
    );
  });

  it("sanitizes unexpected failures", async () => {
    const fake = dependencies({
      readRecipeSheet: async () => {
        throw new Error("private filesystem detail");
      },
    });

    expect(await runSeedCommand([], fake.value)).toBe(1);
    expect(fake.errors).toHaveLength(1);
    expect(fake.errors[0]).toContain("Errors: 1");
    expect(fake.errors[0]).toContain("ERROR SEED_FAILED: Unable to initialize the Recipe catalog.");
  });
});

it("seeds the root workbook into the same database as Order intake and the listener", () => {
  expect(DEFAULT_DATABASE_PATH).toBe(lodyaRuntimeConfiguration({}).databasePath);
  expect(DEFAULT_WORKBOOK_PATH).toBe(resolve(".local/seed/lodya-workbook.xlsx"));
});
