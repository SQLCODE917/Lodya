import {
  buildRecipeSeed,
  type RecipeSeed,
  type RecipeSeedSourceRow,
  type SeedDiagnostic,
} from "./recipe-seed.js";
import {
  type EditableSettings,
  type SettingsDiagnostic,
  validateEditableSettings,
} from "./editable-settings.js";
import { buildOrderSeed } from "./order-ledger.js";
import type { OrderSnapshot, OrderSourceRow } from "./order.js";
import { buildCustomerSeed, type Customer, type CustomerDaysSourceRow } from "./customer-days.js";
import {
  buildMenuPositionSeed,
  type MenuPosition,
  type MenuPositionDiagnostic,
  type MenuPositionSourceRow,
} from "./menu-assignments.js";

export type WorkbookSeed = RecipeSeed &
  Readonly<{
    settings: EditableSettings;
    orders: readonly OrderSnapshot[];
    customers: readonly Customer[];
    menuPositions: readonly MenuPosition[];
  }>;

export type WorkbookSeedReport = Readonly<{
  recipeCount: number;
  componentCount: number;
  settingValueCount: number;
  orderCount: number;
  orderLineCount: number;
  customerCount: number;
  assignedMealPlanDayCount: number;
  menuPositionCount: number;
  menuAssignmentCount: number;
  missingRecipeWarningCount: number;
  warningCount: number;
  errorCount: number;
  diagnostics: readonly (SeedDiagnostic | MenuPositionDiagnostic)[];
}>;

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
  customerRows: readonly CustomerDaysSourceRow[],
  menuRows: readonly MenuPositionSourceRow[],
  store: WorkbookSeedStore,
): Promise<WorkbookSeedReport> {
  const recipeResult = buildRecipeSeed(recipeRows);
  const settingsResult = validateEditableSettings(settingsCandidate);
  if (!settingsResult.ok) throw new WorkbookSettingsValidationError(settingsResult.diagnostics);
  const orders = buildOrderSeed(orderRows);
  const customers = buildCustomerSeed(customerRows);
  const menuResult = buildMenuPositionSeed(menuRows, customers, recipeResult.seed.recipes);
  const seed: WorkbookSeed = {
    recipes: recipeResult.seed.recipes,
    settings: settingsResult.settings,
    orders,
    customers,
    menuPositions: menuResult.menuPositions,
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
    customerCount: customers.length,
    assignedMealPlanDayCount: customers.reduce(
      (count, customer) =>
        count + Object.values(customer.days).filter((value) => value !== null).length,
      0,
    ),
    menuPositionCount: menuResult.menuPositions.length,
    menuAssignmentCount: menuResult.menuPositions.reduce(
      (count, position) =>
        count + Object.values(position.assignments).filter((value) => value !== null).length,
      0,
    ),
    missingRecipeWarningCount: menuResult.diagnostics.length,
    warningCount: recipeResult.diagnostics.length + menuResult.diagnostics.length,
    errorCount: 0,
    diagnostics: [...recipeResult.diagnostics, ...menuResult.diagnostics],
  };
}
