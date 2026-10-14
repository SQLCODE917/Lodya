import {
  COMPONENT_TEXT_FIELDS,
  editRecipeCell,
  type Recipe,
  type RecipeCatalogWarning,
} from "@lodya/core";

export type RecipeEntry = Readonly<{ recipe: Recipe; warnings: readonly RecipeCatalogWarning[] }>;

export function changeRecipeEntry(entry: RecipeEntry, key: string, value: string): RecipeEntry {
  const [source, field] = key.split(":");
  const known = COMPONENT_TEXT_FIELDS.find((candidate) => candidate === field);
  if (known === undefined) return entry;
  const recipe = editRecipeCell(
    entry.recipe,
    source === "name" ? null : Number(source),
    known,
    value,
  );
  return recipe === entry.recipe ? entry : { ...entry, recipe };
}
