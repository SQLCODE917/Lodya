import { serviceWeek, type DemandRange } from "@lodya/core";

export function createPlanningCalendar(date: string) {
  let current = serviceWeek(date);
  let active = current;
  const listeners = new Set<(range: DemandRange) => void>();
  return {
    get current() {
      return current;
    },
    advance(today: string) {
      current = serviceWeek(today);
      if (active.from < current.from) this.select(today);
    },
    get active() {
      return active;
    },
    select(date: string) {
      const next = serviceWeek(date);
      if (next.from < current.from || next.from === active.from) return;
      active = next;
      for (const listener of listeners) listener(active);
    },
    onChange(listener: (range: DemandRange) => void) {
      listeners.add(listener);
    },
  };
}

export type PlanningCalendar = ReturnType<typeof createPlanningCalendar>;
