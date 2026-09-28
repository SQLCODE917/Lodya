import { describe, expect, it } from "vitest";

import { renderRuntimeStatus } from "./view.js";

describe("Runtime Status Renderer", () => {
  it("returns the projected text", () => {
    expect(renderRuntimeStatus({ text: "ready; sqlite; empty", state: "ready" })).toBe(
      "ready; sqlite; empty",
    );
  });
});
