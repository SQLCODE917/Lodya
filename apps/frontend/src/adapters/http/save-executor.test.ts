import { describe, expect, it } from "vitest";
import { UPDATE_SETTINGS_CONTRACT } from "@lodya/core";
import { createFetchExecutor } from "./fetch-executor.js";
import { createSaveExecutor } from "./save-executor.js";

describe("Save Executor", () => {
  it("sends increasing sequences through Core codecs with one page session", async () => {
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
    const save = createSaveExecutor(execute, "page");
    await save(UPDATE_SETTINGS_CONTRACT, record);
    await save(UPDATE_SETTINGS_CONTRACT, record);
    expect(sequences).toEqual([1, 2]);
  });
});
