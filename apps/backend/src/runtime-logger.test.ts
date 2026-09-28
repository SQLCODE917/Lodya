import { describe, expect, it } from "vitest";

import { createRuntimeLogger } from "./runtime-logger.js";

describe("Runtime Logger", () => {
  it("writes debug request fields without record values", () => {
    const lines: string[] = [];
    const logger = createRuntimeLogger("debug", (line) => lines.push(line));
    logger.debug({
      event: "http_request",
      method: "GET",
      path: "/api/orders",
      status: 200,
      durationMs: 1.25,
    });
    expect(JSON.parse(lines[0] ?? "{}")).toEqual({
      level: "debug",
      event: "http_request",
      method: "GET",
      path: "/api/orders",
      status: 200,
      durationMs: 1.25,
    });
  });

  it("writes unexpected error details and causes at every level", () => {
    const lines: string[] = [];
    const logger = createRuntimeLogger("info", (line) => lines.push(line));
    logger.debug({ event: "not_written" });
    logger.error(
      { event: "api_request_failed", method: "GET", path: "/api/settings" },
      new Error("stored value failed", { cause: new Error("invalid date") }),
    );
    expect(lines).toHaveLength(1);
    expect(JSON.parse(lines[0] ?? "{}")).toMatchObject({
      level: "error",
      event: "api_request_failed",
      errorName: "Error",
      errorMessage: "stored value failed",
      errorCause: "Error: invalid date",
    });
  });
});
