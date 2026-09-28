import { RUNTIME_STATUS } from "@lodya/core";
import { describe, expect, it } from "vitest";

import { projectRuntimeStatus } from "./view-model.js";

describe("Runtime Status View Model", () => {
  it("projects checking, ready, and unavailable states", () => {
    expect(projectRuntimeStatus({ phase: "checking", status: null })).toEqual({
      text: "Checking…",
      state: "checking",
    });
    expect(projectRuntimeStatus({ phase: "ready", status: RUNTIME_STATUS })).toEqual({
      text: "ready; sqlite; present",
      state: "ready",
    });
    expect(projectRuntimeStatus({ phase: "unavailable", status: null })).toEqual({
      text: "Unavailable",
      state: "unavailable",
    });
    expect(projectRuntimeStatus({ phase: "ready", status: null })).toEqual({
      text: "Unavailable",
      state: "unavailable",
    });
  });
});
