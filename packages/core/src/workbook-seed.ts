import {
  buildRecipeSeed,
  type RecipeSeed,
  type RecipeSeedReport,
  type RecipeSeedSourceRow,
} from "./recipe-seed.js";
import {
  type EditableSettings,
  type SettingsDiagnostic,
  validateEditableSettings,
} from "./editable-settings.js";
import { buildOrderSeed, type Order, type OrderSourceRow } from "./order-ledger.js";

export type WorkbookSeed = RecipeSeed &
  Readonly<{ settings: EditableSettings; orders: readonly Order[] }>;

export type WorkbookSeedReport = RecipeSeedReport &
  Readonly<{ settingValueCount: number; orderCount: number; orderLineCount: number }>;

export interface WorkbookSeedStore {
  initialize(seed: WorkbookSeed): Promise<void> | void;
}

export class WorkbookSettingsValidationError extends Error {
  readonly code = "WORKBOOK_SETTINGS_INVALID";

  constructor(readonly diagnostics: readonly SettingsDiagnostic[]) {
    super("The Enum sheet contains invalid settings.");
    this.name = "WorkbookSettingsValidationError";
  }
}

export async function seedWorkbook(
  recipeRows: readonly RecipeSeedSourceRow[],
  settingsCandidate: EditableSettings,
  orderRows: readonly OrderSourceRow[],
  store: WorkbookSeedStore,
): Promise<WorkbookSeedReport> {
  const recipeResult = buildRecipeSeed(recipeRows);
  const settingsResult = validateEditableSettings(settingsCandidate);
  if (!settingsResult.ok) throw new WorkbookSettingsValidationError(settingsResult.diagnostics);
  const orders = buildOrderSeed(orderRows);
  const seed: WorkbookSeed = {
    recipes: recipeResult.seed.recipes,
    settings: settingsResult.settings,
    orders,
  };
  await store.initialize(seed);
  return {
    recipeCount: seed.recipes.length,
    componentCount: seed.recipes.reduce((count, recipe) => count + recipe.components.length, 0),
    settingValueCount:
      seed.settings.freeTastingSkus.length +
      seed.settings.oneDayTastingSkus.length +
      seed.settings.healthyMealSkus.length +
      2,
    orderCount: orders.length,
    orderLineCount: orders.reduce((count, order) => count + order.lines.length, 0),
    warningCount: recipeResult.diagnostics.length,
    errorCount: 0,
    diagnostics: recipeResult.diagnostics,
  };
}
