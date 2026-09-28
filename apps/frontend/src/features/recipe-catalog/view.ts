import { renderEmptyState } from "../../shared/presentation/empty-state.js";
import { escapeHtml } from "../../shared/presentation/html.js";
import { renderTableFrame } from "../../shared/presentation/table-frame.js";
import type { ComponentTextField, RecipeCatalogViewModel } from "./view-model.js";

const COMPONENT_COLUMNS = [
  ["chineseDishName", "Chinese dish"],
  ["rawIngredient", "Raw ingredient"],
  ["rawAmount", "Raw amount"],
  ["cookedIngredient", "Cooked ingredient"],
  ["cookedAmount", "Cooked amount"],
  ["chineseNote", "Chinese note"],
  ["englishDishName", "English dish"],
  ["englishRawIngredient", "English raw ingredient"],
  ["englishAmount", "English amount"],
  ["englishNote", "English note"],
] as const satisfies readonly (readonly [ComponentTextField, string])[];

function renderEditor(
  draft: NonNullable<RecipeCatalogViewModel["draft"]>,
  saving: boolean,
): string {
  const componentRows = draft.components
    .map(
      (component) => `<tr>
        <th scope="row">${escapeHtml(component.sourceRow)}</th>
        ${COMPONENT_COLUMNS.map(
          ([field, label]) => `<td><input
            aria-label="${escapeHtml(label)} row ${escapeHtml(component.sourceRow)}"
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
      <legend>Edit Recipe from source row ${escapeHtml(draft.firstSourceRow)}</legend>
      <label>Chinese name
        <input data-recipe-field="chineseName" value="${escapeHtml(draft.chineseName)}">
      </label>
      <label>English name
        <input data-recipe-field="englishName" value="${escapeHtml(draft.englishName)}">
      </label>
      ${renderTableFrame({
        caption: "Recipe Components",
        headings: ["Source row", ...COMPONENT_COLUMNS.map(([, label]) => label)],
        rows: [componentRows],
      })}
      <button type="submit">Save Recipe</button>
    </fieldset>
  </form>`;
}

function renderNameCell(value: string, missing: boolean, fieldLabel: string): string {
  if (!missing) return escapeHtml(value);
  return `<span data-recipe-warning-marker>Missing</span> ${fieldLabel}`;
}

export function renderRecipeCatalog(viewModel: RecipeCatalogViewModel): string {
  if (viewModel.phase === "loading") return "<p>Loading Recipes…</p>";
  if (viewModel.phase === "failed") return '<p role="alert">Unable to load Recipes.</p>';
  if (viewModel.rows.length === 0) return renderEmptyState("No Recipes are available.");
  const rows = viewModel.rows
    .map(
      (row) => `<tr data-status="${row.status}">
        <td>${escapeHtml(row.sourceRow)}</td>
        <td>${renderNameCell(row.chineseName, row.warnings.chineseName, "Chinese name")}</td>
        <td>${renderNameCell(row.englishName, row.warnings.englishName, "English name")}</td>
        <td>${escapeHtml(row.componentCount)}</td>
        <td><button type="button" data-recipe-key="${escapeHtml(row.recipeKey)}" aria-label="Edit ${escapeHtml(row.englishName === "—" ? row.chineseName : row.englishName)}">Edit</button></td>
      </tr>`,
    )
    .join("");
  return `<p data-recipe-message aria-live="polite">${escapeHtml(viewModel.message)}</p>
    ${renderTableFrame({
      caption: "Recipes in Workbook source order",
      headings: ["Source row", "Chinese name", "English name", "Components", "Action"],
      rows: [rows],
    })}
    ${viewModel.draft === null ? "<p>Select a Recipe to edit it.</p>" : renderEditor(viewModel.draft, viewModel.phase === "saving")}`;
}
