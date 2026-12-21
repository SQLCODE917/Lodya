import { describe, expect, it } from "vitest";
import { UPDATE_RECIPE_CONTRACT } from "@lodya/core";
import { createFetchExecutor } from "./fetch-executor.js";
import { createSaveExecutor, createSaveSession } from "./save-executor.js";

const record = {
  sourceKey: "zh:粥",
  chineseName: "粥",
  englishName: "Congee",
  firstSourceRow: 2,
  components: [
    {
      sourceRow: 2,
      chineseDishName: "粥",
      rawIngredient: "米",
      rawAmount: "1 cup",
      cookedIngredient: null,
      cookedAmount: null,
      chineseNote: null,
      englishDishName: "Congee",
      englishRawIngredient: "Rice",
      englishAmount: "1 cup",
      englishNote: null,
    },
  ],
};

describe("Save Executor", () => {
  it("rejects an acknowledgement for a different request sequence", async () => {
    const execute = createFetchExecutor(async () => {
      const wire = UPDATE_RECIPE_CONTRACT.encodeResponse({
        outcome: "superseded",
        sequence: 9,
      });
      return { status: 200, headers: new Headers(wire.headers), text: async () => wire.body };
    });
    const save = createSaveExecutor(execute, createSaveSession("page"));
    await expect(save(UPDATE_RECIPE_CONTRACT, record)).rejects.toThrow("does not match");
  });
  it("shares increasing page sequences across workflow executors through Core codecs", async () => {
    const sequences: number[] = [];
    const execute = createFetchExecutor(async (_path, init) => {
      const parsed = UPDATE_RECIPE_CONTRACT.parseRequest({
        method: init.method ?? "",
        path: UPDATE_RECIPE_CONTRACT.path,
        headers: { "content-type": "application/json" },
        body: String(init.body),
      });
      if (!parsed.ok) throw new Error("Expected a valid save envelope.");
      expect(parsed.value.editSessionId).toBe("page");
      sequences.push(parsed.value.sequence);
      const wire = UPDATE_RECIPE_CONTRACT.encodeResponse({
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
    await save(UPDATE_RECIPE_CONTRACT, record);
    await otherWorkflow(UPDATE_RECIPE_CONTRACT, record);
    await save(UPDATE_RECIPE_CONTRACT, record);
    expect(sequences).toEqual([1, 2, 3]);
  });
});
