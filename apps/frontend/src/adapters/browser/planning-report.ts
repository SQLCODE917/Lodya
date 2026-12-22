import type { PlanningCalendar } from "./planning-calendar.js";

/* v8 ignore start -- Playwright covers report refresh, failure and navigation. */
export function mountPlanningReport<State, Result>(
  container: HTMLElement | null,
  calendar: PlanningCalendar,
  report: {
    initial: State;
    read: (monday: string) => Promise<Result>;
    loaded: (state: State, result: Result) => State;
    failed: (state: State) => State;
    render: (state: State) => string;
  },
) {
  if (!container) return null;
  let state = report.initial;
  const show = (next: State) => {
    state = next;
    container.innerHTML = report.render(state);
  };
  // A failed refresh can retain rows only within the same planning week.
  calendar.onChange(() => show(report.initial));
  return {
    replacePending: true,
    async refresh(current: () => boolean) {
      container.setAttribute("aria-busy", "true");
      try {
        const result = await report.read(calendar.active.from);
        if (!current()) return false;
        show(report.loaded(state, result));
        return true;
      } catch {
        if (current()) show(report.failed(state));
        return false;
      } finally {
        if (current()) container.setAttribute("aria-busy", "false");
      }
    },
  };
}
/* v8 ignore stop */
