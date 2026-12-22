import { expect, it } from "vitest";
import { createPlanningCalendar } from "./planning-calendar.js";

it("keeps one planning week for each app load, independent of historical browsing", () => {
  const calendar = createPlanningCalendar("2026-12-27");
  const selected: string[] = [];
  calendar.onChange((week) => selected.push(week.from));
  expect(calendar.active).toEqual({ from: "2026-12-21", through: "2026-12-28" });
  calendar.select("2026-12-14");
  calendar.select("2026-12-28");
  calendar.select("2027-01-02");
  calendar.select("2026-11-23");
  expect(calendar.active).toEqual({ from: "2026-12-28", through: "2027-01-04" });
  expect(selected).toEqual(["2026-12-28"]);
  expect(createPlanningCalendar("2026-12-27").active).toEqual(calendar.current);
  calendar.advance("2027-01-05");
  expect(calendar.active.from).toBe("2027-01-04");
  expect(selected).toEqual(["2026-12-28", "2027-01-04"]);
});
