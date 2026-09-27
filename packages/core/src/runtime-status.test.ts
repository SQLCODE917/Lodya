import { describe, expect, it } from "vitest";

import { RUNTIME_STATUS, isRuntimeStatus } from "./runtime-status.js";

describe("Runtime Status", () => {
  it("accepts the exact shared status contract", () => {
    expect(isRuntimeStatus(RUNTIME_STATUS)).toBe(true);
    expect(isRuntimeStatus({ status: "ready", store: "sqlite" })).toBe(true);
  });

  it.each([
    null,
    [],
    "ready",
    { status: "starting", store: "sqlite" },
    { status: "ready", store: "memory" },
    { status: "ready", store: "sqlite", path: "/private/database" },
  ])("rejects a non-contract value %#", (value) => {
    expect(isRuntimeStatus(value)).toBe(false);
  });
});
