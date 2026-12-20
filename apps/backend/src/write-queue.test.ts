import { describe, expect, it } from "vitest";
import { WriteQueue } from "./write-queue.js";

const envelope = (sequence: number, editSessionId = "page") => ({
  editSessionId,
  sequence,
  record: sequence,
});

describe("Write Queue", () => {
  it("serializes complete commands across all update operations and drains before closing", async () => {
    const events: string[] = [];
    const logs: unknown[] = [];
    const queue = new WriteQueue({ debug: (fields) => logs.push(fields), error: () => undefined });
    let release = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const first = queue.run("recipes", "private dish", envelope(1), async () => {
      events.push("recipe started");
      await gate;
      events.push("recipe committed");
      return "saved";
    });
    const rest = ["customers", "menuPositions", "settings"].map((operation) =>
      queue.run(operation, "id", envelope(1), async () => {
        events.push(operation);
        return "saved";
      }),
    );
    let closed = false;
    const closing = queue.close().then(() => {
      closed = true;
    });
    await Promise.resolve();
    expect(events).toEqual(["recipe started"]);
    expect(closed).toBe(false);
    release();
    await Promise.all([first, ...rest, closing]);
    expect(events).toEqual([
      "recipe started",
      "recipe committed",
      "customers",
      "menuPositions",
      "settings",
    ]);
    expect(closed).toBe(true);
    await expect(
      queue.run("recipes", "id", envelope(2), async () => "saved"),
    ).rejects.toMatchObject({ code: "STORE_UNAVAILABLE" });
    expect(JSON.stringify(logs)).not.toContain("private dish");
    expect(logs).toContainEqual(
      expect.objectContaining({
        event: "write_finished",
        outcome: "completed",
        waitMs: expect.any(Number),
        durationMs: expect.any(Number),
      }),
    );
  });

  it("skips older and duplicate snapshots and isolates aggregates and sessions", async () => {
    const queue = new WriteQueue();
    const writes: number[] = [];
    const write = async (value: number) => {
      writes.push(value);
      return value;
    };
    expect(await queue.run("recipes", "one", envelope(2), write)).toEqual({
      outcome: "completed",
      sequence: 2,
      result: 2,
    });
    expect(await queue.run("recipes", "one", envelope(1), write)).toEqual({
      outcome: "superseded",
      sequence: 1,
    });
    expect(await queue.run("recipes", "one", envelope(2), write)).toEqual({
      outcome: "superseded",
      sequence: 2,
    });
    await queue.run("recipes", "two", envelope(1), write);
    await queue.run("recipes", "one", envelope(1, "new page"), write);
    expect(writes).toEqual([2, 1, 1]);
  });

  it("continues after failures and remembers their attempted sequence", async () => {
    const queue = new WriteQueue();
    await expect(
      queue.run("recipes", "id", envelope(2), async () => {
        throw new Error("disk failure");
      }),
    ).rejects.toThrow("disk failure");
    expect((await queue.run("recipes", "id", envelope(1), async () => "old")).outcome).toBe(
      "superseded",
    );
    expect(
      await queue.run("recipes", "id", envelope(3), async () => ({ outcome: "invalid" })),
    ).toEqual({ outcome: "completed", sequence: 3, result: { outcome: "invalid" } });
    expect((await queue.run("recipes", "id", envelope(4), async () => "saved")).outcome).toBe(
      "completed",
    );
    await queue.close();
  });
});

it("orders page writes with edits and drains both before shutdown", async () => {
  const queue = new WriteQueue();
  const events: string[] = [];
  const edit = queue.run("recipes", "id", envelope(1), async () => {
    await Promise.resolve();
    events.push("edit");
  });
  const page = queue.enqueue(() => events.push("orders"));
  await queue.close();
  expect(events).toEqual(["edit", "orders"]);
  await Promise.all([edit, page]);
  await expect(queue.enqueue(() => {})).rejects.toMatchObject({ code: "STORE_UNAVAILABLE" });
});
