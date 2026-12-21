import { describe, expect, it } from "vitest";
import { UPDATE_RECIPE_CONTRACT } from "./recipe-catalog.js";
import { completedWrite } from "./queued-write.js";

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
const envelope = {
  editSessionId: "page",
  sequence: 2,
  record,
};

describe("Queued Write contracts", () => {
  it("round trips whole records and sequence acknowledgements", () => {
    expect(
      UPDATE_RECIPE_CONTRACT.parseRequest(UPDATE_RECIPE_CONTRACT.encodeRequest(envelope)),
    ).toEqual({ ok: true, value: envelope });
    for (const ack of [
      completedWrite(2, { outcome: "updated" as const, recipe: record, warnings: [] }),
      { outcome: "superseded" as const, sequence: 1 },
    ]) {
      expect(
        UPDATE_RECIPE_CONTRACT.parseResponse(UPDATE_RECIPE_CONTRACT.encodeResponse(ack)),
      ).toEqual({ ok: true, value: ack });
    }
  });

  it("rejects missing, extra, malformed, and unsafe request metadata", () => {
    const wire = UPDATE_RECIPE_CONTRACT.encodeRequest(envelope);
    for (const value of [
      null,
      [],
      {},
      record,
      { ...envelope, extra: true },
      { ...envelope, editSessionId: " " },
      { ...envelope, editSessionId: 1 },
      { ...envelope, sequence: 0 },
      { ...envelope, sequence: 1.5 },
      { ...envelope, sequence: Number.MAX_SAFE_INTEGER + 1 },
      { ...envelope, record: {} },
    ]) {
      expect(
        UPDATE_RECIPE_CONTRACT.parseRequest({ ...wire, body: JSON.stringify(value) }),
      ).toMatchObject({ ok: false, diagnostic: { code: "INVALID_REQUEST" } });
    }
  });

  it("rejects invalid acknowledgement structure, sequences, statuses, and content types", () => {
    const wire = UPDATE_RECIPE_CONTRACT.encodeResponse({
      outcome: "superseded",
      sequence: 2,
    });
    for (const value of [
      null,
      [],
      {},
      { outcome: "superseded", sequence: 0 },
      { outcome: "superseded", sequence: 2, extra: true },
      { outcome: "other", sequence: 2 },
      { outcome: "completed", sequence: 2 },
      { outcome: "completed", sequence: 2, result: {} },
    ]) {
      expect(
        UPDATE_RECIPE_CONTRACT.parseResponse({ ...wire, body: JSON.stringify(value) }).ok,
      ).toBe(false);
    }
    expect(UPDATE_RECIPE_CONTRACT.parseResponse({ ...wire, status: 422 }).ok).toBe(false);
    expect(UPDATE_RECIPE_CONTRACT.parseResponse({ ...wire, headers: {} }).ok).toBe(false);
    expect(UPDATE_RECIPE_CONTRACT.parseResponse({ ...wire, body: "{" })).toMatchObject({
      ok: false,
      diagnostic: { code: "INVALID_JSON" },
    });
  });
});
