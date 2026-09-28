import { describe, expect, it } from "vitest";

import { renderTableFrame } from "./table-frame.js";

describe("Table Frame", () => {
  it("renders semantic structure, escapes labels, and preserves trusted rows", () => {
    const html = renderTableFrame({
      caption: "<Records>",
      headings: ["Name & value"],
      rows: ["<tr><td>trusted row</td></tr>"],
    });
    expect(html).toContain("<figure data-table-frame>");
    expect(html).toContain("<table>");
    expect(html).toContain("<caption>&lt;Records&gt;</caption>");
    expect(html).toContain('<th scope="col">Name &amp; value</th>');
    expect(html).toContain("<tbody><tr><td>trusted row</td></tr></tbody>");
  });
});
