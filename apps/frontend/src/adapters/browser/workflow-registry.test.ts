import { describe, expect, it } from "vitest";
import { createWorkflowRegistry } from "./workflow-registry.js";
const tick = async () => {
  for (let count = 0; count < 5; count += 1) await Promise.resolve();
};
describe("Workflow Registry", () => {
  it("commits before navigation, defers dirty editable views, and refreshes only selected dependencies", async () => {
    const registry = createWorkflowRegistry({ recipes: ["menu", "report"] });
    const calls: string[] = [];
    let dirty = true;
    registry.register("recipes", {
      refresh: async () => true,
      commitActive: () => calls.push("commit"),
    });
    registry.register("menu", {
      hasUnsaved: () => dirty,
      refresh: async () => {
        calls.push("menu");
        return true;
      },
    });
    registry.register("report", {
      refresh: async () => {
        calls.push("report");
        return true;
      },
    });
    registry.register("missing", null);
    registry.accepted("recipes");
    registry.select("menu");
    await tick();
    expect(calls).toEqual(["commit"]);
    dirty = false;
    registry.changed();
    await tick();
    expect(calls).toEqual(["commit", "menu"]);
    registry.select("report");
    await tick();
    expect(calls).toEqual(["commit", "menu", "report"]);
    registry.select("report");
    await tick();
    expect(calls).toHaveLength(3);
    registry.accepted("unknown");
    await tick();
    expect(calls).toHaveLength(3);
  });
  it("retains failed refreshes and retries on the next selection", async () => {
    const registry = createWorkflowRegistry({ writer: ["report"] });
    let calls = 0;
    registry.register("report", {
      refresh: async () => {
        calls += 1;
        if (calls === 1) throw new Error("offline");
        return calls > 2;
      },
    });
    registry.accepted("writer");
    registry.select("report");
    await tick();
    expect(calls).toBe(1);
    registry.select("report");
    await tick();
    expect(calls).toBe(2);
    registry.select("report");
    await tick();
    expect(calls).toBe(3);
  });
  it("preserves invalidations received while a refresh is in flight", async () => {
    const registry = createWorkflowRegistry({ writer: ["report"] });
    let release = () => {};
    let count = 0;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    registry.register("report", {
      refresh: async () => {
        count += 1;
        if (count === 1) await gate;
        return true;
      },
    });
    registry.accepted("writer");
    registry.select("report");
    await tick();
    registry.accepted("writer");
    await tick();
    expect(count).toBe(1);
    release();
    await tick();
    expect(count).toBe(2);
  });
});

it("discards a slow read when a new version is ready to display", async () => {
  const registry = createWorkflowRegistry({ sync: ["orders"] });
  let release!: () => void;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  const rendered: number[] = [];
  let count = 0;
  registry.register("orders", {
    replacePending: true,
    async refresh(current) {
      const read = ++count;
      if (read === 1) await held;
      if (current()) rendered.push(read);
      return current();
    },
  });
  registry.select("orders");
  registry.accepted("sync");
  await tick();
  registry.accepted("sync");
  await tick();
  expect(rendered).toEqual([2]);
  release();
  await tick();
  expect(rendered).toEqual([2]);
});
