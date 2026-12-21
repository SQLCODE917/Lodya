import { expect, it } from "vitest";
import { renderDemandTables, renderScheduleEditor, renderScheduleWorkflow } from "./view.js";

it("renders explicit forms with accessible labels and escapes Order Line values", () => {
  const editor = renderScheduleEditor({
    lines: [{ value: "2", label: "Meals <test>", selected: true }],
    recipients: [{ value: "a", label: "Recipient (a)", selected: true }],
    product: "Meals & more",
    unresolved: "Unconfirmed",
    start: "2027-01-08",
    allowance: "",
    maxDeliveries: 40,
    skips: "",
    selected: true,
    confirmation: "",
    payment: false,
    verified: false,
    source: "",
  });
  expect(editor).toContain("Meals &lt;test&gt;");
  expect(editor).toContain("Meals &amp; more");
  expect(editor).toContain("First Service Date");
  expect(editor).toContain("Save schedule");
  expect(renderScheduleWorkflow()).toContain("Preview demand");
});

it("renders a warning row for a date conflict and an empty line review", () => {
  const html = renderDemandTables({
    demand: [{ cells: ["2027-01-08", "Conflict"], warning: true }],
    unresolved: [],
  });
  expect(html).toContain("<caption>Dated meal demand</caption>");
  expect(html).toContain('data-status="warning"');
  expect(html).toContain("No unresolved Order Lines on this page.");
});
