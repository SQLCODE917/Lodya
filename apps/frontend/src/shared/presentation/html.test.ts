import { describe, expect, it } from "vitest";

import { escapeHtml } from "./html.js";

describe("HTML presentation", () => {
  it("escapes every HTML-significant character", () => {
    expect(escapeHtml(`<>&"'`)).toBe("&lt;&gt;&amp;&quot;&#39;");
  });
});
