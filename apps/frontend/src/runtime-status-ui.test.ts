import { RUNTIME_STATUS } from "@lodya/core";
import { describe, expect, it } from "vitest";

import {
  UNAVAILABLE_RUNTIME_STATUS,
  mountRuntimeStatus,
  projectRuntimeStatus,
  renderRuntimeStatus,
  resolveRuntimeStatus,
} from "./runtime-status-ui.js";

describe("Runtime Status UI", () => {
  it("projects the ready status into display text", () => {
    expect(projectRuntimeStatus(RUNTIME_STATUS)).toEqual({
      text: "ready; sqlite; present",
      state: "ready",
    });
  });

  it("resolves successful and failed status loads", async () => {
    await expect(resolveRuntimeStatus(async () => RUNTIME_STATUS)).resolves.toEqual({
      text: "ready; sqlite; present",
      state: "ready",
    });
    await expect(
      resolveRuntimeStatus(async () => {
        throw new Error("offline");
      }),
    ).resolves.toBe(UNAVAILABLE_RUNTIME_STATUS);
  });

  it("renders and mounts through an injected DOM edge", async () => {
    const output = { dataset: {} as Record<string, string>, textContent: "" };
    const root = {
      querySelector: () => output,
    } as unknown as ParentNode;

    renderRuntimeStatus(root, UNAVAILABLE_RUNTIME_STATUS);
    expect(output).toEqual({
      dataset: { state: "unavailable" },
      textContent: "Unavailable",
    });

    await mountRuntimeStatus(root, async () => RUNTIME_STATUS);
    expect(output).toEqual({
      dataset: { state: "ready" },
      textContent: "ready; sqlite; present",
    });
  });

  it("renders checking while the injected status load remains pending", async () => {
    const output = { dataset: {} as Record<string, string>, textContent: "" };
    const root = { querySelector: () => output } as unknown as ParentNode;
    let complete: ((value: typeof RUNTIME_STATUS) => void) | undefined;
    const status = new Promise<typeof RUNTIME_STATUS>((resolve) => {
      complete = resolve;
    });

    const mounted = mountRuntimeStatus(root, () => status);
    expect(output).toEqual({ dataset: { state: "checking" }, textContent: "Checking…" });
    complete?.(RUNTIME_STATUS);
    await mounted;
    expect(output).toEqual({ dataset: { state: "ready" }, textContent: "ready; sqlite; present" });
  });

  it("does nothing when the runtime-status output is absent", () => {
    const root = { querySelector: () => null } as unknown as ParentNode;

    expect(() => renderRuntimeStatus(root, UNAVAILABLE_RUNTIME_STATUS)).not.toThrow();
  });
});
