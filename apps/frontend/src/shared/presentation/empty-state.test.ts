import { describe, expect, it } from "vitest";

import { renderEmptyState } from "./empty-state.js";

describe("Empty State", () => {
  it("renders escaped informational content without an alert", () => {
    expect(renderEmptyState("No <Records>.")).toBe(
      '<p role="status" data-empty-state>No &lt;Records&gt;.</p>',
    );
  });
});
