import { expect, it } from "vitest";
import {
  decideScheduleEntitlement,
  schedulePurchaseEvidence,
  type ScheduleLine,
} from "@lodya/core";
import { projectWeek, projectResults, projectSchedule } from "./view-model.js";

const manual: ScheduleLine = {
  lineId: 7,
  orderNumber: "MANUAL-7",
  orderName: "Alex Chen",
  otherNames: ["Chris Chen"],
  productName: "Meals",
  sku: "PACKAGE",
  quantity: 2,
  schedule: null,
  entitlement: decideScheduleEntitlement(
    schedulePurchaseEvidence("manual", "PACKAGE", 2, new Map()),
  ),
};

it("offers the names but leaves a multi-unit manual purchase unallocated", () => {
  expect(projectSchedule(manual, "2026-12-14")).toMatchObject({
    days: null,
    limit: 40,
    names: ["Alex Chen", "Chris Chen"],
  });
  const page = projectResults({ page: 0, total: 26, lines: [manual], selected: null });
  expect(page).toMatchObject({
    next: true,
    previous: false,
    matches: [{ name: "Alex Chen / Chris Chen", id: 7, blocked: false }],
  });
});

it("keeps namesakes and explicit numbers visible while marking overlaps and protecting history", () => {
  const range = { from: "2026-12-14", through: "2026-12-21" };
  const lines = [7, 8, 9].map((lineId) => ({
    ...manual,
    lineId,
    schedule: {
      lineId,
      customerId: lineId === 9 ? "b" : "a",
      days: [{ date: range.from, mealPlanDay: lineId, skipped: false }],
      closed: false,
      revision: 1,
    },
  }));
  const week = projectWeek(range, {
    lines,
    today: "2026-12-15",
    customers: ["a", "b"].map((customerId) => ({ customerId, displayName: "Chris Chen" })),
    demand: [],
    overlaps: [{ date: range.from, lineIds: [7, 8] }],
  });
  expect(week.rows[0]?.cells[0]?.readOnly).toBe(true);
  expect(week.rows[0]?.cells[1]?.readOnly).toBe(false);
  expect(week.rows.map((row) => row.cells[0]?.recordKey)).toEqual(["7", "8", "9"]);
  expect(week.rows[0]?.cells[0]?.warning).toMatch(/Overlapping/);
  expect(week.rows[1]?.cells[0]?.value).toBe("8");
  expect(week.rows[2]?.cells[0]?.value).toBe("9");
  expect(week.rows[2]?.cells[6]).toBeNull();
});
