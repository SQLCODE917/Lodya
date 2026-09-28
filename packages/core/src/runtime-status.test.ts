import { describe, expect, it } from "vitest";

import {
  EMPTY_RUNTIME_STATUS,
  RUNTIME_STATUS,
  getRuntimeStatus,
  isRuntimeStatus,
} from "./runtime-status.js";

describe("Runtime Status", () => {
  it("accepts the exact shared status contract", () => {
    expect(isRuntimeStatus(RUNTIME_STATUS)).toBe(true);
    expect(isRuntimeStatus(EMPTY_RUNTIME_STATUS)).toBe(true);
  });

  it("reads both Data State values through the Port", async () => {
    await expect(getRuntimeStatus({ inspect: () => "empty" })).resolves.toEqual(
      EMPTY_RUNTIME_STATUS,
    );
    await expect(getRuntimeStatus({ inspect: () => "present" })).resolves.toEqual(RUNTIME_STATUS);
  });

  it.each([
    null,
    [],
    "ready",
    { status: "starting", store: "sqlite" },
    { status: "ready", store: "memory" },
    { status: "ready", store: "sqlite" },
    { status: "ready", store: "sqlite", dataState: "unknown" },
    { status: "ready", store: "sqlite", dataState: "empty", path: "/private/database" },
  ])("rejects a non-contract value %#", (value) => {
    expect(isRuntimeStatus(value)).toBe(false);
  });
});
