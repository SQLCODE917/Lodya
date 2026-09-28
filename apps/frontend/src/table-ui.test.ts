import { describe, expect, it } from "vitest";

import { escapeHtml, renderTableFrame } from "./table-ui.js";

describe("Table UI", () => {
  it("renders one semantic table frame and escapes owned labels", () => {
    expect(escapeHtml(`<>&"'`)).toBe("&lt;&gt;&amp;&quot;&#39;");
    const html = renderTableFrame({
      caption: "<Records>",
      headings: ["Name & value"],
      rows: ["<tr><td>trusted row</td></tr>"],
    });
    expect(html).toContain("<table>");
    expect(html).toContain("<caption>&lt;Records&gt;</caption>");
    expect(html).toContain('<th scope="col">Name &amp; value</th>');
    expect(html).toContain("<tbody><tr><td>trusted row</td></tr></tbody>");
  });
});
