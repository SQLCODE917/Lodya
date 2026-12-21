import type { PlanningCalendar } from "../../adapters/browser/planning-calendar.js";
import {
  APPROVE_SOUP_CONTRACT,
  LIST_RECIPES_CONTRACT,
  SCHEDULE_DISCOVERY_CONTRACT,
  SOUP_MENU_PREVIEW_CONTRACT,
  type SoupRecipientInput,
} from "@lodya/core";
import type { NetworkExecutor } from "../../adapters/http/fetch-executor.js";
import {
  projectSoupDraft,
  projectSoupLines,
  projectSoupOptions,
  projectSoupTotals,
} from "./view-model.js";
import {
  renderSoupApproval,
  renderSoupDraft,
  renderSoupForm,
  renderSoupPreview,
  renderSoupTotals,
  soupOptions,
} from "./view.js";

/* v8 ignore start -- The protected Playwright test exercises this adapter in the Local Runtime. */
export function mountSoupMenuPreview(
  root: ParentNode,
  execute: NetworkExecutor,
  onApproved: (date: string) => void,
  calendar: PlanningCalendar,
) {
  const container = root.querySelector<HTMLElement>("#soup-menu-preview-view");
  if (container === null) return () => {};
  container.innerHTML = renderSoupPreview();

  const details = container.querySelector("details");
  const formRegion = container.querySelector<HTMLElement>("[data-soup-form]");
  const status = container.querySelector<HTMLOutputElement>("[data-soup-status]");
  const resultRegion = container.querySelector<HTMLElement>("[data-soup-result]");
  if (!details || !formRegion || !status || !resultRegion)
    throw new Error("Soup menu preview controls are missing.");

  let revision = 0;
  const invalidate = () => {
    revision++;
    resultRegion.replaceChildren();
    status.value = "";
    const submit = formRegion.querySelector<HTMLButtonElement>('button[type="submit"]');
    if (submit) submit.disabled = false;
  };
  const setWeek = () => {
    const date = formRegion.querySelector<HTMLInputElement>('[name="date"]');
    if (date) {
      invalidate();
      date.min = calendar.current.from;
      date.value = calendar.active.from;
    }
  };
  calendar.onChange(setWeek);
  const searchRequests = new WeakMap<HTMLInputElement, number>();
  formRegion.addEventListener("input", async (event) => {
    const input = event.target;
    if (!(input instanceof HTMLInputElement) || !input.matches("[data-soup-line-search]")) {
      invalidate();
      return;
    }
    const field = input.dataset.soupLineSearch;
    if (field !== "first" && field !== "second") return;
    const select = formRegion.querySelector<HTMLSelectElement>(`[name="${field}-lineId"]`);
    const message = formRegion.querySelector<HTMLOutputElement>(
      `[data-soup-search-status="${field}"]`,
    );
    if (!select || !message) return;
    const request = (searchRequests.get(input) ?? 0) + 1;
    searchRequests.set(input, request);
    try {
      const found = await execute(SCHEDULE_DISCOVERY_CONTRACT, {
        search: input.value,
        status: "confirmed",
        page: 0,
        selectedLineId: null,
      });
      if (searchRequests.get(input) !== request || !input.isConnected) return;
      const selected = select.selectedOptions[0];
      const options = projectSoupLines(found.lines);
      const retained =
        selected?.value && !options.some((option) => option.value === selected.value)
          ? selected
          : null;
      select.innerHTML = `<option value="">Choose an Order Line</option>${soupOptions(options)}`;
      if (retained) select.add(retained);
      select.value = selected?.value ?? "";
      message.value =
        found.total > found.lines.length
          ? "Narrow the search to see more matches."
          : found.total === 0
            ? "No matching confirmed schedules."
            : "";
    } catch {
      if (searchRequests.get(input) === request)
        message.value = "Could not find Order Lines. Try again.";
    }
  });
  formRegion.addEventListener("change", (event) => {
    if (event.target instanceof HTMLInputElement && event.target.matches("[data-soup-line-search]"))
      return;
    invalidate();
  });
  details.addEventListener("toggle", async () => {
    invalidate();
    if (!details.open) return;
    const request = revision;
    status.value = "Loading Order Lines and Recipes…";
    formRegion.replaceChildren();
    try {
      const [service, catalog] = await Promise.all([
        execute(SCHEDULE_DISCOVERY_CONTRACT, {
          search: "",
          status: "confirmed",
          page: 0,
          selectedLineId: null,
        }),
        execute(LIST_RECIPES_CONTRACT, undefined),
      ]);
      if (request !== revision) return;
      formRegion.innerHTML = renderSoupForm(projectSoupOptions(service.lines, catalog));
      setWeek();
      status.value = "";
    } catch {
      if (request === revision)
        status.value =
          "Could not load preview inputs. Close and reopen Soup menu preview to retry.";
    }
  });

  formRegion.addEventListener(
    "toggle",
    (event) => {
      const pair = event.target;
      if (!(pair instanceof HTMLDetailsElement) || !pair.matches("[data-soup-pair]")) return;
      invalidate();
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
    if (!(event.target instanceof HTMLFormElement)) return;
    const submit = event.target.querySelector<HTMLButtonElement>('button[type="submit"]');
    if (!submit || submit.disabled) return;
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
    const request = ++revision;
    submit.disabled = true;
    resultRegion.replaceChildren();
    status.value = "Preparing soup menu preview…";
    try {
      const pair = fields.has("second-lineId")
        ? { ...policy, first, second: recipient("second") }
        : null;
      const result = await execute(SOUP_MENU_PREVIEW_CONTRACT, pair ?? { ...policy, ...first });
      if (request !== revision) return;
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
        const review = result.approval;
        if (pair !== null && review !== undefined) {
          resultRegion.insertAdjacentHTML("beforeend", renderSoupApproval());
          const approve = resultRegion.querySelector<HTMLButtonElement>("[data-approve-soup]");
          approve?.addEventListener("click", async () => {
            if (request !== revision || approve.disabled) return;
            approve.disabled = true;
            status.value = "Approving Soup placements…";
            try {
              const saved = await execute(APPROVE_SOUP_CONTRACT, { query: pair, review });
              if (saved.outcome !== "rejected") onApproved(pair.date);
              if (request !== revision) return;
              status.value =
                saved.outcome === "rejected"
                  ? saved.reason
                  : saved.outcome === "approved"
                    ? "Soup placements approved."
                    : "Soup placements were already approved.";
            } catch {
              if (request === revision)
                status.value = "Could not approve Soup placements. Try again.";
            } finally {
              approve.disabled = false;
            }
          });
        }
        return;
      }
      resultRegion.innerHTML = renderSoupDraft(projectSoupDraft(result.draft));
      status.value = result.draft.issue ?? "Soup menu draft updated.";
    } catch {
      if (request === revision) status.value = "Could not preview the soup menu. Try again.";
    } finally {
      if (request === revision) submit.disabled = false;
    }
  });
  return (source: "local" | "remote-schedule" = "local") => {
    if (!formRegion.childElementCount) return;
    if (source === "remote-schedule" && !status.value) return;
    invalidate();
    if (source === "remote-schedule") {
      status.value = "A schedule changed in another tab. Preview again.";
    }
  };
}
/* v8 ignore stop */
