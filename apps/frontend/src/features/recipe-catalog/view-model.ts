import { recordStatus, type RecordEdit } from "../../shared/editing/record-state.js";
import type { EditableCell } from "../../shared/presentation/editable-cell.js";
import type { RecipeEntry } from "./controller.js";

const COLUMNS = [
  ["chineseDishName", "Chinese Name"],
  ["rawIngredient", "Raw ingredient"],
  ["rawAmount", "Amount/portion"],
  ["cookedIngredient", "Cooked ingredient"],
  ["cookedAmount", "Amount/portion"],
  ["chineseNote", "Note"],
  ["englishDishName", "English Dish Name"],
  ["englishRawIngredient", "English Raw Ingredient"],
  ["englishAmount", "English Amount/portion"],
  ["englishNote", "Note"],
] as const;

const FIELD_LABELS = {
  chineseDishName: "Chinese name",
  rawIngredient: "Raw ingredient",
  rawAmount: "Raw amount/portion",
  cookedIngredient: "Cooked ingredient",
  cookedAmount: "Cooked amount/portion",
  chineseNote: "Chinese note",
  englishDishName: "English name",
  englishRawIngredient: "English raw ingredient",
  englishAmount: "English amount/portion",
  englishNote: "English note",
};

export type RecipeCatalogViewModel = Readonly<{
  phase: "loading" | "ready" | "failed";
  headings: readonly string[];
  rows: readonly Readonly<{
    recordKey: string;
    warning: boolean;
    cells: readonly EditableCell[];
  }>[];
}>;

export function projectRecipeCatalog(
  states: readonly RecordEdit<RecipeEntry>[],
  phase: RecipeCatalogViewModel["phase"] = "ready",
): RecipeCatalogViewModel {
  return {
    phase,
    headings: COLUMNS.map(([, label]) => label),
    rows: states.flatMap((state) => {
      const { recipe, warnings } = state.record;
      const names = {
        chineseDishName: recipe.chineseName ?? "",
        englishDishName: recipe.englishName ?? "",
      };
      const components = recipe.components.length === 0 ? [null] : recipe.components;
      return components.map((component, index) => ({
        recordKey: recipe.sourceKey,
        warning: warnings.length > 0,
        cells: COLUMNS.map(([field]): EditableCell => {
          const name = field === "chineseDishName" || field === "englishDishName";
          if (component === null && !name)
            return {
              recordKey: recipe.sourceKey,
              key: `readonly:${field}`,
              label: FIELD_LABELS[field],
              value: "",
            };
          const missing =
            name &&
            warnings.some(
              ({ code }) =>
                code ===
                (field === "chineseDishName" ? "MISSING_CHINESE_NAME" : "MISSING_ENGLISH_NAME"),
            );
          return {
            recordKey: recipe.sourceKey,
            key: `${component?.sourceRow ?? "name"}:${field}`,
            label: `${FIELD_LABELS[field]} ingredient ${index + 1} of ${recipe.englishName || recipe.chineseName || "Recipe"}`,
            value: name ? names[field] : (component?.[field] ?? ""),
            kind: field === "chineseNote" || field === "englishNote" ? "multiline" : "text",
            warning: missing
              ? field === "chineseDishName"
                ? "Chinese name"
                : "English name"
              : null,
            status: recordStatus(state),
          };
        }),
      }));
    }),
  };
}
