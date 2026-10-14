import { describe, expect, it } from "vitest";
import { UPDATE_SETTINGS_CONTRACT } from "@lodya/core";
import { createFetchExecutor } from "./fetch-executor.js";
import { createSaveExecutor, createSaveSession } from "./save-executor.js";

describe("Save Executor", () => {
  it("rejects an acknowledgement for a different request sequence", async () => {
    const execute = createFetchExecutor(async () => {
      const wire = UPDATE_SETTINGS_CONTRACT.encodeResponse({ outcome: "superseded", sequence: 9 });
      return { status: 200, headers: new Headers(wire.headers), text: async () => wire.body };
    });
    const save = createSaveExecutor(execute, createSaveSession("page"));
    await expect(
      save(UPDATE_SETTINGS_CONTRACT, {
        freeTastingSkus: [],
        oneDayTastingSkus: [],
        healthyMealSkus: [],
        planningDateFrom: "2026-01-01",
        planningDateTo: "2026-01-07",
      }),
    ).rejects.toThrow("does not match");
  });
  it("shares increasing page sequences across workflow executors through Core codecs", async () => {
    const sequences: number[] = [];
    const record = {
      freeTastingSkus: [],
      oneDayTastingSkus: [],
      healthyMealSkus: [],
      planningDateFrom: "2026-01-01",
      planningDateTo: "2026-01-07",
    };
    const execute = createFetchExecutor(async (_path, init) => {
      const parsed = UPDATE_SETTINGS_CONTRACT.parseRequest({
        method: init.method ?? "",
        path: UPDATE_SETTINGS_CONTRACT.path,
        headers: { "content-type": "application/json" },
        body: String(init.body),
      });
      if (!parsed.ok) throw new Error("Expected a valid save envelope.");
      expect(parsed.value.editSessionId).toBe("page");
      sequences.push(parsed.value.sequence);
      const wire = UPDATE_SETTINGS_CONTRACT.encodeResponse({
        outcome: "superseded",
        sequence: parsed.value.sequence,
      });
      return {
        status: wire.status,
        headers: new Headers(wire.headers),
        text: async () => wire.body,
      };
    });
    const session = createSaveSession("page");
    const save = createSaveExecutor(execute, session);
    const otherWorkflow = createSaveExecutor(execute, session);
    await save(UPDATE_SETTINGS_CONTRACT, record);
    await otherWorkflow(UPDATE_SETTINGS_CONTRACT, record);
    await save(UPDATE_SETTINGS_CONTRACT, record);
    expect(sequences).toEqual([1, 2, 3]);
  });
});
