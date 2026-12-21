import { describe, expect, it } from "vitest";
import {
  seedWorkbook,
  UPDATE_RECIPE_CONTRACT,
  UPDATE_CUSTOMER_CONTRACT,
  UPDATE_MENU_POSITION_CONTRACT,
  UPDATE_SETTINGS_CONTRACT,
  RUNTIME_STATUS_CONTRACT,
  type WorkbookSeed,
  type FirstPartyNetworkContract,
  type SaveEnvelope,
  type SaveAcknowledgement,
} from "@lodya/core";
import { createApiHandler } from "./api-handler.js";
import { startHttpListener } from "./http-listener.js";
import { WriteQueue } from "./write-queue.js";

describe("Queued HTTP writes", () => {
  it("queues all four routes around complete use cases, serves reads, and drains before resource closure", async () => {
    const days = {
      monday: 1,
      tuesday: null,
      wednesday: null,
      thursday: null,
      friday: null,
      saturday: null,
      sunday: null,
      nextMonday: null,
    };
    let seed: WorkbookSeed | undefined;
    await seedWorkbook(
      [
        {
          sourceRow: 2,
          chineseDishName: "Dish",
          rawIngredient: "Rice",
          rawAmount: "1",
          cookedIngredient: null,
          cookedAmount: null,
          chineseNote: null,
          englishDishName: "Dish",
          englishRawIngredient: "Rice",
          englishAmount: "1",
          englishNote: null,
        },
      ],
      {
        freeTastingSkus: [],
        oneDayTastingSkus: [],
        healthyMealSkus: [],
        planningDateFrom: "2026-01-01",
        planningDateTo: "2026-01-07",
      },
      [],
      [{ sourceRow: 2, displayName: "Customer", days }],
      [
        {
          sourceRow: 2,
          customerDisplayName: "Customer",
          displayGroup: 1,
          dishes: {
            monday: "Dish",
            tuesday: null,
            wednesday: null,
            thursday: null,
            friday: null,
            saturday: null,
            sunday: null,
            nextMonday: null,
          },
        },
      ],
      {
        initialize: (value) => {
          seed = value;
        },
      },
    );
    if (seed === undefined) throw new Error("Expected a Workbook seed.");
    const initial = seed;
    const recipe = initial.recipes[0],
      customer = initial.customers[0],
      menu = initial.menuPositions[0];
    if (recipe === undefined || customer === undefined || menu === undefined)
      throw new Error("Expected seeded records.");
    const events: string[] = [];
    const queued: unknown[] = [];
    const logger = {
      debug: (fields: Readonly<Record<string, string | number | boolean | null>>) => {
        if (fields.event === "write_queued") queued.push(fields);
      },
      error: () => undefined,
    };
    const writes = new WriteQueue(logger);
    let release = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const handler = createApiHandler(
      {
        list: () => initial.recipes,
        find: async () => {
          events.push("recipe read");
          await gate;
          return recipe;
        },
        replace: () => {
          events.push("recipe committed");
        },
      },
      {
        load: () => initial.settings,
        replace: () => {
          events.push("settings committed");
        },
      },
      { list: () => [] },
      {
        list: () => initial.customers,
        find: () => {
          events.push("customer read");
          return customer;
        },
        replace: () => {
          events.push("customer committed");
        },
      },
      {
        list: () => initial.menuPositions,
        find: () => {
          events.push("menu read");
          return menu;
        },
        replace: () => {
          events.push("menu committed");
        },
      },
      { inspect: () => "present" },
      async () => {
        throw new Error("Unexpected order fetch");
      },
      { save: () => false },
      {
        discover: () => ({ lines: [], page: 0, total: 0, selected: null }),
        candidates: () => [],
        exact: () => [],
      },
      {
        enabled: false,
        approve: async () => ({ outcome: "rejected", reason: "No Soup mapping." }),
        list: () => ({ placements: [], prep: [] }),
      },
      logger,
      writes,
      () => ({ from: "2026-12-21", through: "2026-12-28" }),
    );
    const runtime = await startHttpListener({
      handler,
      host: "127.0.0.1",
      port: 0,
      closeResources: async () => {
        await writes.close();
        events.push("resources closed");
      },
    });
    async function send<T, R>(
      contract: FirstPartyNetworkContract<SaveEnvelope<T>, SaveAcknowledgement<R>>,
      record: T,
    ) {
      const request = contract.encodeRequest({ editSessionId: "page", sequence: 1, record });
      const response = await fetch(`${runtime.origin}${request.path}`, {
        method: request.method,
        headers: request.headers,
        body: request.body,
      });
      const parsed = contract.parseResponse({
        status: response.status,
        headers: Object.fromEntries(response.headers.entries()),
        body: await response.text(),
      });
      if (!parsed.ok) throw new Error("Expected an acknowledged queued write.");
      return parsed.value;
    }
    try {
      const first = send(UPDATE_RECIPE_CONTRACT, recipe);
      await expect.poll(() => events.length).toBe(1);
      const others = [
        send(UPDATE_SETTINGS_CONTRACT, { healthyMealSkus: initial.settings.healthyMealSkus }),
        send(UPDATE_CUSTOMER_CONTRACT, customer),
        send(UPDATE_MENU_POSITION_CONTRACT, menu),
      ];
      await expect.poll(() => queued.length).toBe(4);
      expect(events).toEqual(["recipe read"]);
      const read = await fetch(`${runtime.origin}${RUNTIME_STATUS_CONTRACT.path}`);
      expect(read.status).toBe(200);
      await read.text();
      const closing = runtime.close();
      expect(events).not.toContain("resources closed");
      release();
      const results = await Promise.all([first, ...others]);
      expect(results.every((result) => result.outcome === "completed")).toBe(true);
      await closing;
      expect(events.slice(0, 2)).toEqual(["recipe read", "recipe committed"]);
      expect(events).toContain("settings committed");
      expect(events).toContain("customer committed");
      expect(events).toContain("menu committed");
      expect(events.at(-1)).toBe("resources closed");
    } finally {
      release();
      await runtime.close();
    }
  });
});
