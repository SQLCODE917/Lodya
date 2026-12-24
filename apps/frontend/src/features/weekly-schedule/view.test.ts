import { expect, it } from "vitest";
import { renderSchedule, renderResults, renderWeek } from "./view.js";

it("keeps order names and product text literal in the finder, recipient picker and sheet", () => {
  const name = "<img src=x>";
  const results = renderResults({
    previous: false,
    next: true,
    matches: [{ id: 2, name, blocked: false, action: { label: "Select" }, detail: "Plan" }],
  });
  const form = renderSchedule({
    order: name,
    names: [name, "Sam"],
    customers: [],
    schedule: null,

    issue: null,
    start: "2026-12-14",
    days: null,

    limit: 40,
  });
  const grid = renderWeek({
    headings: ["Customer name", "Monday"],
    caption: "Weekly schedule",
    today: 2,
    readOnly: false,
    rows: [
      {
        name,
        lineId: 2,
        closed: false,
        action: { label: "End scheduling", tooltip: "Keep existing meals." },
        detail: "Order 1",
        title: "Monthly",
        cells: [
          {
            key: "2026-12-14",
            value: "1",
            label: name,
            recordKey: "2",
            kind: "integer",
            readOnly: false,
          },
        ],
      },
    ],
  });
  for (const html of [form, results, grid]) {
    expect(html).toContain("&lt;img src=x&gt;");
    expect(html).not.toContain(name);
  }
  expect(form).toContain("Meal day");
  expect(form).not.toContain("allowance");
  expect(results).toContain("More matches");
  expect(grid).toContain('scope="row"');
  expect(grid).toContain("End scheduling");
  expect(grid).toContain('aria-description="');
  expect(grid).not.toContain("Close row");
});
