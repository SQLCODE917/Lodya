import { RUNTIME_STATUS } from "@lodya/core";
import { describe, expect, it } from "vitest";

import { INITIAL_RUNTIME_STATUS_STATE, reduceRuntimeStatus } from "./controller.js";

describe("Runtime Status controller", () => {
  it("records ready and unavailable outcomes", () => {
    expect(
      reduceRuntimeStatus(INITIAL_RUNTIME_STATUS_STATE, {
        type: "loaded",
        status: RUNTIME_STATUS,
      }),
    ).toEqual({ phase: "ready", status: RUNTIME_STATUS });
    expect(reduceRuntimeStatus(INITIAL_RUNTIME_STATUS_STATE, { type: "failed" })).toEqual({
      phase: "unavailable",
      status: null,
    });
  });
});
