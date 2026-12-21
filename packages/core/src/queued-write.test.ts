import { describe, expect, it } from "vitest";
import { UPDATE_MENU_POSITION_CONTRACT } from "./menu-assignments.js";
import { completedWrite } from "./queued-write.js";

const record = {
  menuPositionId: "menu-position:2",
  customerId: "customer:2",
  customerDisplayName: "Customer",
  sourceRow: 2,
  position: 1,
  displayGroup: 1,
  assignments: {
    monday: null,
    tuesday: null,
    wednesday: null,
    thursday: null,
    friday: null,
    saturday: null,
    sunday: null,
    nextMonday: null,
  },
};
const envelope = {
  editSessionId: "page",
  sequence: 2,
  record,
};

describe("Queued Write contracts", () => {
  it("round trips whole records and sequence acknowledgements", () => {
    expect(
      UPDATE_MENU_POSITION_CONTRACT.parseRequest(
        UPDATE_MENU_POSITION_CONTRACT.encodeRequest(envelope),
      ),
    ).toEqual({ ok: true, value: envelope });
    for (const ack of [
      completedWrite(2, { outcome: "updated" as const, menuPosition: record, warnings: [] }),
      { outcome: "superseded" as const, sequence: 1 },
    ]) {
      expect(
        UPDATE_MENU_POSITION_CONTRACT.parseResponse(
          UPDATE_MENU_POSITION_CONTRACT.encodeResponse(ack),
        ),
      ).toEqual({ ok: true, value: ack });
    }
  });

  it("rejects missing, extra, malformed, and unsafe request metadata", () => {
    const wire = UPDATE_MENU_POSITION_CONTRACT.encodeRequest(envelope);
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
        UPDATE_MENU_POSITION_CONTRACT.parseRequest({ ...wire, body: JSON.stringify(value) }),
      ).toMatchObject({ ok: false, diagnostic: { code: "INVALID_REQUEST" } });
    }
  });

  it("rejects invalid acknowledgement structure, sequences, statuses, and content types", () => {
    const wire = UPDATE_MENU_POSITION_CONTRACT.encodeResponse({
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
        UPDATE_MENU_POSITION_CONTRACT.parseResponse({ ...wire, body: JSON.stringify(value) }).ok,
      ).toBe(false);
    }
    expect(UPDATE_MENU_POSITION_CONTRACT.parseResponse({ ...wire, status: 422 }).ok).toBe(false);
    expect(UPDATE_MENU_POSITION_CONTRACT.parseResponse({ ...wire, headers: {} }).ok).toBe(false);
    expect(UPDATE_MENU_POSITION_CONTRACT.parseResponse({ ...wire, body: "{" })).toMatchObject({
      ok: false,
      diagnostic: { code: "INVALID_JSON" },
    });
  });
});
