import {
  LIST_RECIPES_CONTRACT,
  SERVICE_PREVIEW_CONTRACT,
  SOUP_MENU_PREVIEW_CONTRACT,
  type SoupRecipientInput,
} from "@lodya/core";
import type { NetworkExecutor } from "../../adapters/http/fetch-executor.js";
import { projectSoupDraft, projectSoupOptions, projectSoupTotals } from "./view-model.js";
import { renderSoupDraft, renderSoupForm, renderSoupPreview, renderSoupTotals } from "./view.js";

/* v8 ignore start -- The protected Playwright test exercises this adapter in the Local Runtime. */
export function mountSoupMenuPreview(root: ParentNode, execute: NetworkExecutor): void {
  const container = root.querySelector<HTMLElement>("#soup-menu-preview-view");
  if (container === null) return;
  container.innerHTML = renderSoupPreview();

  const details = container.querySelector("details");
  const formRegion = container.querySelector<HTMLElement>("[data-soup-form]");
  const status = container.querySelector<HTMLOutputElement>("[data-soup-status]");
  const resultRegion = container.querySelector<HTMLElement>("[data-soup-result]");
  if (!details || !formRegion || !status || !resultRegion)
    throw new Error("Soup menu preview controls are missing.");

  let busy = false;
  details.addEventListener("toggle", async () => {
    if (!details.open || busy) return;
    busy = true;
    status.value = "Loading Order Lines and Recipes…";
    resultRegion.replaceChildren();
    formRegion.replaceChildren();
    try {
      const [service, catalog] = await Promise.all([
        execute(SERVICE_PREVIEW_CONTRACT, null),
        execute(LIST_RECIPES_CONTRACT, undefined),
      ]);
      if (service.outcome === "rejected") {
        status.value = service.reason;
        return;
      }
      formRegion.innerHTML = renderSoupForm(projectSoupOptions(service.preview, catalog));
      status.value = "";
    } catch {
      status.value = "Could not load preview inputs. Close and reopen Soup menu preview to retry.";
    } finally {
      busy = false;
    }
  });

  formRegion.addEventListener(
    "toggle",
    (event) => {
      const pair = event.target;
      if (!(pair instanceof HTMLDetailsElement) || !pair.matches("[data-soup-pair]")) return;
      const template = pair.querySelector("template");
      if (template === null) return;
      if (pair.open) pair.append(template.content);
      else {
        const second = pair.querySelector("fieldset");
        if (second !== null) template.content.append(second);
      }
    },
    true,
  );

  formRegion.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (busy || !(event.target instanceof HTMLFormElement)) return;
    const fieldset = event.target.querySelector("fieldset");
    if (fieldset === null) return;
    const fields = new FormData(event.target);
    const value = (key: string) => String(fields.get(key) ?? "");
    const list = (key: string) => fields.getAll(key).map(String);
    const recipient = (field: "first" | "second"): SoupRecipientInput => {
      const portions = value(`${field}-portions`);
      return {
        lineId: Number(value(`${field}-lineId`)),
        weekTwoStart: value(`${field}-weekTwoStart`) || null,
        weekOneConfirmed: fields.has(`${field}-weekOne`),
        portions: portions === "" ? null : Number(portions),
      };
    };
    const policy = {
      date: value("date"),
      weekOneRecipeKeys: list("weekOneRecipes"),
      weekTwoRecipeKeys: list("weekTwoRecipes"),
    };
    const first = recipient("first");
    busy = true;
    fieldset.disabled = true;
    resultRegion.replaceChildren();
    status.value = "Preparing soup menu preview…";
    try {
      const result = await execute(
        SOUP_MENU_PREVIEW_CONTRACT,
        fields.has("second-lineId")
          ? { ...policy, first, second: recipient("second") }
          : { ...policy, ...first },
      );
      if (result.outcome === "rejected") {
        status.value = result.reason;
        return;
      }
      if (result.outcome === "pair") {
        resultRegion.innerHTML =
          renderSoupDraft(...result.drafts.map((draft) => projectSoupDraft(draft, true))) +
          renderSoupTotals(projectSoupTotals(result.totals));
        status.value =
          result.totals.length === 0
            ? "Soup preview incomplete."
            : result.totals.length === 1
              ? "Shared soup."
              : "Separate soups required.";
        return;
      }
      resultRegion.innerHTML = renderSoupDraft(projectSoupDraft(result.draft));
      status.value = result.draft.issue ?? "Soup menu draft updated.";
    } catch {
      status.value = "Could not preview the soup menu. Try again.";
    } finally {
      fieldset.disabled = false;
      busy = false;
    }
  });
}
/* v8 ignore stop */
