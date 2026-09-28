export type RecipeSeedSourceRow = Readonly<{
  sourceRow: number;
  chineseDishName: string | null;
  rawIngredient: string | null;
  rawAmount: string | null;
  cookedIngredient: string | null;
  cookedAmount: string | null;
  chineseNote: string | null;
  englishDishName: string | null;
  englishRawIngredient: string | null;
  englishAmount: string | null;
  englishNote: string | null;
}>;

export type RecipeComponent = RecipeSeedSourceRow;

export type Recipe = Readonly<{
  sourceKey: string;
  chineseName: string | null;
  englishName: string | null;
  firstSourceRow: number;
  components: readonly RecipeComponent[];
}>;

export type SeedDiagnosticCode =
  | "CONFLICTING_ENGLISH_NAME"
  | "DUPLICATE_SOURCE_ROW"
  | "MISSING_CHINESE_NAME"
  | "MISSING_ENGLISH_NAME"
  | "RECIPE_NAME_REQUIRED"
  | "SOURCE_ROW_INVALID";

export type SeedDiagnostic = Readonly<{
  severity: "warning" | "error";
  code: SeedDiagnosticCode;
  sheet: "Recipes";
  cell: string;
  message: string;
}>;

export type RecipeSeed = Readonly<{
  recipes: readonly Recipe[];
}>;

export type RecipeSeedReport = Readonly<{
  recipeCount: number;
  componentCount: number;
  warningCount: number;
  errorCount: number;
  diagnostics: readonly SeedDiagnostic[];
}>;

export interface RecipeSeedStore {
  initialize(seed: RecipeSeed): Promise<void> | void;
}

export class RecipeSeedValidationError extends Error {
  readonly code = "RECIPE_SEED_INVALID";

  constructor(readonly diagnostics: readonly SeedDiagnostic[]) {
    super("The Recipes sheet contains invalid source rows.");
    this.name = "RecipeSeedValidationError";
  }
}

type MutableRecipe = {
  sourceKey: string;
  chineseName: string | null;
  englishName: string | null;
  firstSourceRow: number;
  components: RecipeComponent[];
};

const SOURCE_VALUE_FIELDS = [
  "chineseDishName",
  "rawIngredient",
  "rawAmount",
  "cookedIngredient",
  "cookedAmount",
  "chineseNote",
  "englishDishName",
  "englishRawIngredient",
  "englishAmount",
  "englishNote",
] as const satisfies readonly (keyof RecipeSeedSourceRow)[];

function sourceCell(column: "A" | "G", sourceRow: number): string {
  return `${column}${sourceRow}`;
}

function nonempty(value: string | null): string | null {
  return value !== null && value.trim().length > 0 ? value : null;
}

function normalizeRow(row: RecipeSeedSourceRow): RecipeComponent {
  const normalized: Record<string, string | number | null> = { sourceRow: row.sourceRow };
  for (const field of SOURCE_VALUE_FIELDS) normalized[field] = nonempty(row[field]);
  return normalized as RecipeComponent;
}

function error(code: SeedDiagnosticCode, cell: string, message: string): SeedDiagnostic {
  return { severity: "error", code, sheet: "Recipes", cell, message };
}

function warning(code: SeedDiagnosticCode, cell: string, message: string): SeedDiagnostic {
  return { severity: "warning", code, sheet: "Recipes", cell, message };
}

export function buildRecipeSeed(sourceRows: readonly RecipeSeedSourceRow[]): Readonly<{
  seed: RecipeSeed;
  diagnostics: readonly SeedDiagnostic[];
}> {
  const recipes = new Map<string, MutableRecipe>();
  const sourceRowsSeen = new Set<number>();
  const errors: SeedDiagnostic[] = [];

  for (const sourceRow of sourceRows) {
    const row = normalizeRow(sourceRow);
    if (!Number.isInteger(row.sourceRow) || row.sourceRow < 2) {
      errors.push(
        error(
          "SOURCE_ROW_INVALID",
          sourceCell("A", row.sourceRow),
          `Recipes source row ${row.sourceRow} must be an integer greater than one.`,
        ),
      );
      continue;
    }
    if (sourceRowsSeen.has(row.sourceRow)) {
      errors.push(
        error(
          "DUPLICATE_SOURCE_ROW",
          sourceCell("A", row.sourceRow),
          `Recipes source row ${row.sourceRow} occurs more than once.`,
        ),
      );
      continue;
    }
    sourceRowsSeen.add(row.sourceRow);

    const chineseName = row.chineseDishName;
    const englishName = row.englishDishName;
    if (chineseName === null && englishName === null) {
      errors.push(
        error(
          "RECIPE_NAME_REQUIRED",
          sourceCell("A", row.sourceRow),
          "A nonempty Recipes row must contain a Chinese or English dish name.",
        ),
      );
      continue;
    }

    const sourceKey = chineseName === null ? `en:${englishName}` : `zh:${chineseName}`;
    const existing = recipes.get(sourceKey);
    if (existing === undefined) {
      recipes.set(sourceKey, {
        sourceKey,
        chineseName,
        englishName,
        firstSourceRow: row.sourceRow,
        components: [row],
      });
      continue;
    }

    if (
      englishName !== null &&
      existing.englishName !== null &&
      englishName !== existing.englishName
    ) {
      errors.push(
        error(
          "CONFLICTING_ENGLISH_NAME",
          sourceCell("G", row.sourceRow),
          `The Chinese Recipe "${chineseName}" has conflicting English names.`,
        ),
      );
      continue;
    }
    existing.englishName ??= englishName;
    existing.components.push(row);
  }

  const orderedRecipes = [...recipes.values()];
  const diagnostics: SeedDiagnostic[] = [];
  for (const recipe of orderedRecipes) {
    if (recipe.chineseName === null) {
      diagnostics.push(
        warning(
          "MISSING_CHINESE_NAME",
          sourceCell("A", recipe.firstSourceRow),
          `Recipe "${recipe.englishName}" has no Chinese name.`,
        ),
      );
    }
    if (recipe.englishName === null) {
      diagnostics.push(
        warning(
          "MISSING_ENGLISH_NAME",
          sourceCell("G", recipe.firstSourceRow),
          `Recipe "${recipe.chineseName}" has no English name.`,
        ),
      );
    }
  }

  if (errors.length > 0) throw new RecipeSeedValidationError([...errors, ...diagnostics]);

  return { seed: { recipes: orderedRecipes }, diagnostics };
}

export async function seedRecipeCatalog(
  sourceRows: readonly RecipeSeedSourceRow[],
  store: RecipeSeedStore,
): Promise<RecipeSeedReport> {
  const { seed, diagnostics } = buildRecipeSeed(sourceRows);
  await store.initialize(seed);
  return {
    recipeCount: seed.recipes.length,
    componentCount: seed.recipes.reduce((count, recipe) => count + recipe.components.length, 0),
    warningCount: diagnostics.length,
    errorCount: 0,
    diagnostics,
  };
}
