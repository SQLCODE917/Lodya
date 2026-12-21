import { expect, it } from "vitest";
import { renderNewSchedule, renderResults, renderWeek } from "./view.js";

it("keeps order names and product text literal in the finder, recipient picker and sheet", () => {
  const name = "<img src=x>";
  const results = renderResults({
    previous: false,
    next: true,
    matches: [{ id: 2, name, blocked: false, action: "Select", detail: "Plan" }],
  });
  const form = renderNewSchedule({
    order: name,
    names: [name, "Sam"],
    start: "2026-12-14",
    days: null,
    allocate: true,
    quantity: 3,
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
        detail: "Order 1",
        title: "Monthly",
        cells: [{ key: "2026-12-14", value: "1", label: name, recordKey: "2", kind: "integer" }],
      },
    ],
  });
  for (const html of [form, results, grid]) {
    expect(html).toContain("&lt;img src=x&gt;");
    expect(html).not.toContain(name);
  }
  expect(form).toContain("Confirm allocation");
  expect(results).toContain("More matches");
  expect(grid).toContain('scope="row"');
});
