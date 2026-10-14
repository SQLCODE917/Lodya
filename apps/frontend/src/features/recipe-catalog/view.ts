import { renderEmptyState } from "../../shared/presentation/empty-state.js";
import { escapeHtml } from "../../shared/presentation/html.js";
import { renderMissingMarker } from "../../shared/presentation/missing-marker.js";
import { renderTableFrame } from "../../shared/presentation/table-frame.js";
import type { ComponentTextField, RecipeCatalogViewModel } from "./view-model.js";

const COMPONENT_COLUMNS = [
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
] as const satisfies readonly (readonly [ComponentTextField, string])[];

const COMPONENT_LABELS: Record<ComponentTextField, string> = {
  chineseDishName: "Chinese dish",
  rawIngredient: "Raw ingredient",
  rawAmount: "Raw amount/portion",
  cookedIngredient: "Cooked ingredient",
  cookedAmount: "Cooked amount/portion",
  chineseNote: "Chinese note",
  englishDishName: "English dish",
  englishRawIngredient: "English raw ingredient",
  englishAmount: "English amount/portion",
  englishNote: "English note",
};

function renderEditor(
  draft: NonNullable<RecipeCatalogViewModel["draft"]>,
  saving: boolean,
): string {
  const componentRows = draft.components
    .map(
      (component) => `<tr>
        ${COMPONENT_COLUMNS.map(
          ([field]) => `<td><input
            aria-label="${escapeHtml(COMPONENT_LABELS[field])} ingredient ${escapeHtml(component.number)}"
            data-component-field="${field}"
            data-source-row="${escapeHtml(component.sourceRow)}"
            value="${escapeHtml(component.values[field])}"
          ></td>`,
        ).join("")}
      </tr>`,
    )
    .join("");
  return `<form data-recipe-form>
    <fieldset ${saving ? "disabled" : ""}>
      <legend>Edit Recipe: ${escapeHtml(draft.englishName || draft.chineseName)}</legend>
      <label>Chinese name
        <input data-recipe-field="chineseName" value="${escapeHtml(draft.chineseName)}">
      </label>
      <label>English name
        <input data-recipe-field="englishName" value="${escapeHtml(draft.englishName)}">
      </label>
      ${renderTableFrame({
        caption: "Recipe ingredients and instructions",
        headings: COMPONENT_COLUMNS.map(([, label]) => label),
        rows: [componentRows],
      })}
      <button type="submit">Save Recipe</button>
    </fieldset>
  </form>`;
}

function renderNameCell(value: string, missing: boolean, fieldLabel: string): string {
  if (!missing) return escapeHtml(value);
  return renderMissingMarker(fieldLabel);
}

export function renderRecipeCatalog(viewModel: RecipeCatalogViewModel): string {
  if (viewModel.phase === "loading") return "<p>Loading Recipes…</p>";
  if (viewModel.phase === "failed") return '<p role="alert">Unable to load Recipes.</p>';
  if (viewModel.rows.length === 0) return renderEmptyState("No Recipes are available.");
  const rows = viewModel.rows.flatMap((row) => {
    const components =
      row.components.length === 0
        ? [
            {
              chineseDishName: row.chineseName,
              rawIngredient: "",
              rawAmount: "",
              cookedIngredient: "",
              cookedAmount: "",
              chineseNote: "",
              englishDishName: row.englishName,
              englishRawIngredient: "",
              englishAmount: "",
              englishNote: "",
            },
          ]
        : row.components;
    return components.map(
      (component, index) => `<tr data-status="${row.status}">
        ${COMPONENT_COLUMNS.map(([field]) => {
          const content =
            field === "chineseDishName"
              ? renderNameCell(component[field], row.warnings.chineseName, "Chinese name")
              : field === "englishDishName"
                ? renderNameCell(component[field], row.warnings.englishName, "English name")
                : escapeHtml(component[field]);
          return `<td>${content}</td>`;
        }).join("")}
        <td>${index === 0 ? `<button type="button" data-recipe-key="${escapeHtml(row.recipeKey)}" aria-label="Edit ${escapeHtml(row.englishName || row.chineseName)}">Edit</button>` : ""}</td>
      </tr>`,
    );
  });
  return `<p data-recipe-message aria-live="polite">${escapeHtml(viewModel.message)}</p>
    ${renderTableFrame({
      caption: "Recipes",
      headings: [...COMPONENT_COLUMNS.map(([, label]) => label), "Action"],
      rows,
    })}
    ${viewModel.draft === null ? "<p>Select a Recipe to edit it.</p>" : renderEditor(viewModel.draft, viewModel.phase === "saving")}`;
}
