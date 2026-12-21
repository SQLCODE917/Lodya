import type { PlanningCalendar } from "../../adapters/browser/planning-calendar.js";
import { APPROVED_SOUP_CONTRACT } from "@lodya/core";
import type { NetworkExecutor } from "../../adapters/http/fetch-executor.js";
import { projectApprovedSoup } from "./view-model.js";
import { renderApprovedSoup, renderApprovedSoupForm } from "./view.js";

/* v8 ignore start -- Playwright exercises the dated panels against the Local Runtime. */
export function mountApprovedSoup(
  root: ParentNode,
  execute: NetworkExecutor,
  calendar: PlanningCalendar,
) {
  let active: HTMLDetailsElement | undefined;
  let changeWeek: (() => void) | undefined;
  calendar.onChange(() => changeWeek?.());
  let refresh: ((date: string) => void) | undefined;
  for (const panel of root.querySelectorAll<HTMLDetailsElement>("details[data-approved-soup]")) {
    const region = panel.querySelector<HTMLElement>("[data-approved-region]");
    if (!region) continue;
    const mode = panel.dataset.approvedSoup === "prep" ? "prep" : "placements";
    panel.addEventListener("toggle", () => {
      if (!panel.open) {
        region.replaceChildren();
        if (active === panel) {
          active = undefined;
          refresh = undefined;
          changeWeek = undefined;
        }
        return;
      }
      if (active && active !== panel) {
        active.open = false;
        active.querySelector("[data-approved-region]")?.replaceChildren();
      }
      active = panel;
      region.innerHTML = renderApprovedSoupForm();
      const form = region.querySelector("form");
      const input = form?.querySelector("input");
      const result = region.querySelector("[data-approved-result]");
      const status = region.querySelector("output");
      if (!form || !input || !result || !status) return;
      let revision = 0;
      const clear = () => {
        revision++;
        status.value = "";
        result.replaceChildren();
      };
      input.value = calendar.active.from;
      changeWeek = () => {
        clear();
        input.value = calendar.active.from;
      };
      const load = async () => {
        clear();
        const request = revision;
        try {
          const snapshot = await execute(APPROVED_SOUP_CONTRACT, input.value);
          if (request !== revision || !form.isConnected) return;
          result.innerHTML = renderApprovedSoup(projectApprovedSoup(snapshot, mode));
          status.value = snapshot.placements.length === 0 ? "No approved Soup for this date." : "";
        } catch {
          if (request === revision && form.isConnected)
            status.value = "Could not load approved Soup. Try again.";
        }
      };
      form.addEventListener("input", clear);
      form.addEventListener("submit", (event) => {
        event.preventDefault();
        void load();
      });
      refresh = (date) => {
        if (input.value === date) void load();
      };
    });
  }
  return (date: string) => refresh?.(date);
}
/* v8 ignore stop */
