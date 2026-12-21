import { expect, it } from "vitest";
import { renderSoupDraft, renderSoupForm, renderSoupPreview } from "./view.js";

it("renders the preview controls and escapes Recipe and Order Line labels", () => {
  expect(renderSoupPreview()).toContain("<summary>Soup menu preview</summary>");
  const form = renderSoupForm({
    lines: [{ value: "2", label: "Purchase <2>" }],
    recipes: [{ value: "x", label: "Soup & herbs" }],
  });
  expect(form).toContain("Purchase &lt;2&gt;");
  expect(form).toContain("Soup &amp; herbs");
  expect(form).toContain("Week 2 start date");
  expect(form).toContain("Confirmed soup portions");
});

it("renders an explained empty slot in the semantic draft table", () => {
  const table = renderSoupDraft({
    cells: ["2027-01-08", "No approved soup Recipe"],
    warning: true,
  });
  expect(table).toContain("<caption>Soup menu draft</caption>");
  expect(table).toContain('data-status="warning"');
  expect(table).toContain("No approved soup Recipe");
});
