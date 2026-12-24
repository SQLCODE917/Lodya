import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { expect, it, vi } from "vitest";
import {
  listOrderLedger,
  ORDER_LEDGER_CONTRACT,
  SERVICE_PREVIEW_CONTRACT,
  previewServiceDemand,
  saveServiceSchedule,
} from "@lodya/core";
import { importHistory } from "../../../../apps/backend/src/import-history.js";
import { openDatabase } from "../../../../apps/backend/src/sqlite/open-database.js";
import { SqliteOrderIntake } from "../../../../apps/backend/src/sqlite/order-intake.js";
import { SqliteOrderLedger } from "../../../../apps/backend/src/sqlite/order-ledger.js";
import { SqliteScheduleReads } from "../../../../apps/backend/src/sqlite/schedule-reads.js";
import { SqliteServiceSchedules } from "../../../../apps/backend/src/sqlite/service-schedules.js";
import { SqliteCustomerDays } from "../../../../apps/backend/src/sqlite/customer-days.js";
import { fetchOrders } from "../../../../apps/backend/src/orders/squarespace.js";
import { exampleOrder } from "../../fixtures/squarespace/variations.mjs";
import { kitchen, provider } from "./kitchen.mjs";

it("initializes one mixed week atomically and never rewrites a reorder, blank or later edit", async () => {
  const { databasePath, webRoot } = await kitchen();
  const path = join(webRoot, "week.json");
  const monday = "2026-12-14";
  const through = "2026-12-21";
  const today = "2026-12-22";
  vi.setSystemTime(new Date(`${today}T12:00Z`));
  try {
    const manual = [
      [13, 14, 15, 16, 17, 18],
      [23, null, 24, 25, 26, 27],
      [7, null, 8, null, 9, 10],
      [1, 2, 3, 4, 5, 6],
      [5, 6, 7, 8, 9, 10],
      [1, 2, null, null, 3, 4],
    ].map((days, i) => ({
      name: i === 3 ? "Indigo Moss" : `Test Guest ${i}`,
      manualId: `counter-${i}`,
      days: [...days, null, null],
    }));
    const store = {
      name: "Nova Fern",
      lineId: 2,
      orderNumber: "403",
      days: [null, null, 1, 2, null, null, null, null],
    };
    const rows = [...manual, store];
    {
      using db = await openDatabase(databasePath);
      const report = await fetchOrders(
        new SqliteOrderIntake(db),
        provider({ orders: [exampleOrder(403)] }),
        "full",
      );
      expect(report.added).toBe(1);
    }
    async function run(entries: unknown[]) {
      await writeFile(path, JSON.stringify({ monday, rows: entries }));
      const output: string[] = [];
      const code = await importHistory([path], { LODYA_DATABASE_PATH: databasePath }, (s) =>
        output.push(s),
      );
      expect(output.join(" ")).not.toMatch(/Moss|Fern|Guest/);
      return { code, output: output[0] };
    }
    expect(await run([...manual, { ...store, orderNumber: "wrong" }])).toEqual({
      code: 1,
      output: "Row 7: purchase or recipient mismatch.",
    });
    {
      using db = await openDatabase(databasePath);
      expect(db.prepare("SELECT count(*) AS n FROM orders").get()).toEqual({ n: 1 });
      for (const table of ["customers", "service_schedules", "schedule_days"])
        expect(db.prepare(`SELECT count(*) AS n FROM ${table}`).get()).toEqual({ n: 0 });
    }
    expect(await run(rows)).toEqual({
      code: 0,
      output: JSON.stringify({
        manualOrdersAdded: 6,
        schedulesAdded: 7,
        deliveriesAdded: 33,
        unchanged: 0,
      }),
    });
    {
      using db = await openDatabase(databasePath);
      const reads = new SqliteScheduleReads(db);
      const customers = new SqliteCustomerDays(db);
      const result = await previewServiceDemand({ from: monday, through }, customers, reads, today);
      if (result.outcome !== "ready") throw Error(result.reason);
      expect(result.preview.demand).toEqual([]);
      expect(result.preview.lines).toHaveLength(7);
      expect(
        SERVICE_PREVIEW_CONTRACT.parseResponse(SERVICE_PREVIEW_CONTRACT.encodeResponse(result)).ok,
      ).toBe(true);
      expect(db.prepare("SELECT count(*) AS n FROM schedule_days").get()).toEqual({ n: 33 });
      const next = () =>
        previewServiceDemand(
          { from: "2027-01-04", through: "2027-01-11" },
          customers,
          reads,
          today,
        );
      expect(await next()).toMatchObject({
        outcome: "ready",
        preview: { lines: result.preview.lines, demand: [] },
      });
      const first = result.preview.lines[0]?.schedule;
      if (!first) throw Error("Missing schedule");
      const toggle = (closed: boolean, expectedRevision: number) =>
        saveServiceSchedule(
          { lineId: first.lineId, closed, expectedRevision },
          reads,
          customers,
          new SqliteServiceSchedules(db),
          today,
        );
      db.exec(
        "CREATE TEMP TRIGGER protect_days BEFORE DELETE ON schedule_days BEGIN SELECT RAISE(ABORT,'calendar rewritten'); END",
      );
      expect(await toggle(true, 1)).toMatchObject({
        outcome: "saved",
        schedule: { revision: 2, closed: true },
      });
      expect(await toggle(true, 1)).toMatchObject({ outcome: "saved", schedule: { revision: 2 } });
      expect(await toggle(false, 1)).toMatchObject({
        outcome: "rejected",
        reason: "This schedule changed. Reload it before saving.",
      });
      expect(await next()).toMatchObject({
        outcome: "ready",
        preview: { lines: result.preview.lines.slice(1), demand: [] },
      });
      expect(await toggle(false, 2)).toMatchObject({ outcome: "saved", schedule: { revision: 3 } });
      db.exec("DROP TRIGGER protect_days");
      const page = listOrderLedger(new SqliteOrderLedger(db), {
        search: "Indigo Moss",
        page: 0,
        selected: null,
      });
      expect(page.total).toBe(2);
      expect(
        ORDER_LEDGER_CONTRACT.parseResponse(ORDER_LEDGER_CONTRACT.encodeResponse(page)).ok,
      ).toBe(true);
      expect(page.orders[1]).toMatchObject({
        orderNumber: "manual:history-counter-3",
        createdOn: null,
        lines: [
          { sku: null, quantity: null, productName: null, recurringCustomerName: "Indigo Moss" },
        ],
      });
      const lineId = page.orders[1]?.lines[0]?.sourceRow;
      if (!lineId) throw Error("Missing reorder");
      expect(
        await saveServiceSchedule(
          {
            lineId,
            customerId: `order-line:${lineId}`,
            expectedRevision: 1,
            date: today,
            mealPlanDay: 7,
          },
          reads,
          customers,
          new SqliteServiceSchedules(db),
          today,
        ),
      ).toMatchObject({ outcome: "saved", schedule: { revision: 2 } });
    }
    expect(await run(rows)).toEqual({
      code: 0,
      output: JSON.stringify({
        manualOrdersAdded: 0,
        schedulesAdded: 0,
        deliveriesAdded: 0,
        unchanged: 7,
      }),
    });
    expect(
      await run([...manual, { ...store, days: [1, null, null, 2, null, null, null, null] }]),
    ).toEqual({ code: 1, output: "Row 7: saved schedule differs from this week." });
    using db = await openDatabase(databasePath);
    expect(db.prepare("SELECT count(*) AS n FROM orders").get()).toEqual({ n: 7 });
    expect(db.prepare("SELECT count(*) AS n FROM schedule_days").get()).toEqual({ n: 34 });
    expect(
      db
        .prepare(
          "SELECT service_date,meal_plan_day,revision FROM schedule_days JOIN service_schedules USING(line_id) WHERE service_date>?",
        )
        .all(through),
    ).toEqual([{ service_date: today, meal_plan_day: 7, revision: 2 }]);
    expect(db.prepare("PRAGMA foreign_key_check").all()).toEqual([]);
  } finally {
    vi.useRealTimers();
  }
});

it("keeps private values out of history command diagnostics", async () => {
  const { databasePath, webRoot } = await kitchen();
  const path = join(webRoot, "private.json");
  const log: string[] = [];
  const run = (args: string[]) =>
    importHistory(args, { LODYA_DATABASE_PATH: databasePath }, (message) => log.push(message));
  expect(await run([])).toBe(1);
  expect(await run([path])).toBe(1);
  await writeFile(path, '{"name":"private"');
  expect(await run([path])).toBe(1);
  expect(log).toEqual([
    "Supply one local history file.",
    "Cannot read history file.",
    "Invalid history JSON.",
  ]);
});
