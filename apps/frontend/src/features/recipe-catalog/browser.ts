import { LIST_RECIPES_CONTRACT, UPDATE_RECIPE_CONTRACT } from "@lodya/core";
import {
  mountRecordWorkflow,
  type WorkflowHandle,
  type WorkflowOptions,
} from "../../adapters/browser/record-workflow.js";
import { createSaveExecutor } from "../../adapters/http/save-executor.js";
import type { NetworkExecutor } from "../../adapters/http/fetch-executor.js";
import { changeRecipeEntry, type RecipeEntry } from "./controller.js";
import { projectRecipeCatalog } from "./view-model.js";
import { renderRecipeCatalog } from "./view.js";

/* v8 ignore start -- Playwright covers the browser adapter. */
export async function mountRecipeCatalog(
  root: ParentNode,
  execute: NetworkExecutor,
  hooks: WorkflowOptions = {},
): Promise<WorkflowHandle | null> {
  const container = root.querySelector<HTMLElement>("#recipe-catalog-view");
  if (container === null) return null;
  const save = createSaveExecutor(execute);
  return mountRecordWorkflow(container, {
    ...hooks,
    async load(): Promise<readonly RecipeEntry[]> {
      const catalog = await execute(LIST_RECIPES_CONTRACT, undefined);
      return catalog.recipes.map((recipe) => ({
        recipe,
        warnings: catalog.warnings.filter(({ recipeKey }) => recipeKey === recipe.sourceKey),
      }));
    },
    key: (entry) => entry.recipe.sourceKey,
    change: changeRecipeEntry,
    async save(entry) {
      const ack = await save(UPDATE_RECIPE_CONTRACT, entry.recipe);
      if (ack.outcome === "superseded") return ack;
      const result = ack.result;
      if (result.outcome === "updated")
        return { outcome: "saved", record: { recipe: result.recipe, warnings: result.warnings } };
      return {
        outcome: "failed",
        message:
          result.outcome === "not_found"
            ? "This Recipe no longer exists."
            : result.diagnostics.map(({ message }) => message).join(" "),
      };
    },
    project: projectRecipeCatalog,
    render: renderRecipeCatalog,
    cells: (view) => view.rows.flatMap((row) => row.cells),
  });
}
/* v8 ignore stop */
