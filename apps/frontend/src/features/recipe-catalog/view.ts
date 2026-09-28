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

export function renderRecipeCatalog(viewModel: RecipeCatalogViewModel): string {
  if (viewModel.phase === "loading") return "<p>Loading Recipes…</p>";
  if (viewModel.phase === "failed") return '<p role="alert">Unable to load Recipes.</p>';
  if (viewModel.rows.length === 0) return renderEmptyState("No Recipes are available.");
  const rows = viewModel.rows
    .map(
      (row) => `<tr>
        <td>${escapeHtml(row.sourceRow)}</td>
        <td>${escapeHtml(row.chineseName)}</td>
        <td>${escapeHtml(row.englishName)}</td>
        <td>${escapeHtml(row.componentCount)}</td>
        <td><button type="button" data-recipe-key="${escapeHtml(row.recipeKey)}">Edit ${escapeHtml(row.englishName === "—" ? row.chineseName : row.englishName)}</button></td>
      </tr>`,
    )
    .join("");
  const warnings = viewModel.warnings.map((warning) => `<li>${escapeHtml(warning)}</li>`).join("");
  return `<aside data-diagnostics aria-live="polite">
      <p data-recipe-message>${escapeHtml(viewModel.message)}</p>
      ${warnings.length === 0 ? "" : `<h3>Recipe warnings</h3><ul>${warnings}</ul>`}
    </aside>
    ${renderTableFrame({
      caption: "Recipes in Workbook source order",
      headings: ["Source row", "Chinese name", "English name", "Components", "Action"],
      rows: [rows],
    })}
    ${viewModel.draft === null ? "<p>Select a Recipe to edit it.</p>" : renderEditor(viewModel.draft, viewModel.phase === "saving")}`;
}
