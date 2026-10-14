import { describe, expect, it } from "vitest";

import { renderMissingMarker } from "./missing-marker.js";

describe("Missing Marker", () => {
  it("renders a static warning badge followed by an escaped label", () => {
    expect(renderMissingMarker("English <name>")).toBe(
      "<span data-warning-marker>Missing</span> English &lt;name&gt;",
    );
  });
});
