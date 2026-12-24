import { expect, it } from "vitest";
import { renderButton } from "./button.js";

it("defaults to a plain non-submitting button and escapes text and attributes", () => {
  expect(renderButton("Next")).toBe('<button type="button">Next</button>');
  const html = renderButton("<Save>", {
    type: "submit",
    data: { item: '" onclick="oops' },
    accessibleName: 'Select "Ann"',
    tooltip: "Meals & history",
    context: { heading: "<Alice>", detail: "A & B" },
    disabled: true,
  });
  expect(html).toContain('type="submit"');
  expect(html).toContain("disabled");
  expect(html).toContain('aria-label="Select &quot;Ann&quot;"');
  expect(html).toContain('aria-description="Meals &amp; history"');
  expect(html).toContain("&lt;Alice&gt;<small>A &amp; B</small>");
  expect(html).toContain("&lt;Save&gt;");
  expect(html).not.toContain('onclick="');
  expect(() => renderButton("Go", { data: { "x onclick": 1 } })).toThrow(
    "Invalid button data attribute",
  );
});
