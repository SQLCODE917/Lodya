import { describe, expect, it } from "vitest";
import {
  acknowledgeRecord,
  beginDraft,
  changeDraft,
  commitRecord,
  createRecordEdit,
  draftChanged,
  failRecord,
  recordStatus,
  retryRecord,
  supersedeRecord,
} from "./record-state.js";

describe("Record edit state", () => {
  const original = { first: "one", second: "two" };
  it("does not submit unchanged records", () => {
    const state = createRecordEdit(original);
    expect(commitRecord(state, original)).toBe(state);
    expect(recordStatus(state)).toBe("saved");
  });
  it("keeps every committed value while acknowledging an older snapshot", () => {
    const first = { ...original, first: "new" };
    const second = { ...first, second: "later" };
    const state = commitRecord(commitRecord(createRecordEdit(original), first), second);
    const acknowledged = acknowledgeRecord(state, 1, first);
    expect(acknowledged.record).toEqual(second);
    expect(acknowledged.acknowledged).toEqual(first);
    expect(acknowledged.pending).toEqual([2]);
    expect(recordStatus(acknowledged)).toBe("saving");
  });
  it("ignores reversed acknowledgements and applies current normalization", () => {
    const state = commitRecord(
      commitRecord(createRecordEdit(original), { ...original, first: "a" }),
      { ...original, first: "b" },
    );
    const latest = { ...original, first: "normalized" };
    const complete = acknowledgeRecord(state, 2, latest);
    expect(recordStatus(complete)).toBe("saved");
    expect(acknowledgeRecord(complete, 1, original).record).toEqual(latest);
    expect(acknowledgeRecord(complete, 2, original).record).toEqual(latest);
  });
  it("retains failures, retries current snapshots, and ignores obsolete failures", () => {
    const pending = commitRecord(createRecordEdit(original), { ...original, first: "new" });
    const failed = failRecord(pending, 1, "Rejected");
    expect(recordStatus(failed)).toBe("failed");
    const retry = retryRecord(failed);
    expect(retry.record).toEqual(failed.record);
    expect(retry.attempt).toBe(2);
    expect(failRecord(retry, 1, "Old failure").error).toBeNull();
    expect(recordStatus(acknowledgeRecord(retry, 2, retry.record))).toBe("saved");
  });
  it("does not clear a newer failure when an earlier save succeeds", () => {
    const first = commitRecord(createRecordEdit(original), { ...original, first: "new" });
    const next = commitRecord(first, { ...first.record, second: "invalid" });
    const failed = failRecord(next, 2, "New failure");
    expect(acknowledgeRecord(failed, 1, first.record).error).toBe("New failure");
  });
  it("never marks a superseded request as persisted", () => {
    const state = commitRecord(createRecordEdit(original), { ...original, first: "new" });
    const superseded = supersedeRecord(state, 1);
    expect(superseded.acknowledged).toBe(original);
    expect(recordStatus(superseded)).toBe("unsaved");
  });
  it("keeps unfinished text separate and deduplicates identical cell commits", () => {
    const draft = beginDraft("one");
    expect(draftChanged(draft)).toBe(false);
    expect(draftChanged(changeDraft(draft, "two"))).toBe(true);
    expect(draftChanged(beginDraft("two"))).toBe(false);
    expect(draft.value).toBe("one");
  });
});
