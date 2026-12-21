import { expect, it } from "vitest";
import {
  decideScheduleEntitlement,
  schedulePurchaseEvidence,
  type ScheduleLine,
} from "@lodya/core";
import { projectWeek, projectResults, projectNewSchedule } from "./view-model.js";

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
    { kind: "unscheduled" },
  ),
};

it("offers the names but leaves a multi-unit manual purchase unallocated", () => {
  expect(projectNewSchedule(manual, "2026-12-14")).toMatchObject({
    days: null,
    allocate: true,
    names: ["Alex Chen", "Chris Chen"],
  });
  const page = projectResults({ page: 0, total: 26, lines: [manual], selected: null });
  expect(page).toMatchObject({
    next: true,
    previous: false,
    matches: [{ name: "Alex Chen / Chris Chen", id: 7, blocked: false }],
  });
});

it("keeps namesakes on distinct rows and withholds overlaps instead of inventing day numbers", () => {
  const range = { from: "2026-12-14", through: "2026-12-21" };
  const lines = [7, 8, 9].map((lineId) => ({
    ...manual,
    lineId,
    entitlement: decideScheduleEntitlement(manual.entitlement.evidence, {
      kind: "saved",
      allowance: 12,
    }),
    schedule: {
      lineId,
      customerId: lineId === 9 ? "b" : "a",
      firstServiceDate: range.from,
      deliveryAllowance: 12,
      skippedDates: [],
      revision: 1,
    },
  }));
  const week = projectWeek(range, range.from, {
    lines,
    customers: ["a", "b"].map((customerId) => ({ customerId, displayName: "Chris Chen" })),
    demand: [
      { lineIds: [7, 8], customerId: "a", date: range.from, mealPlanDay: null, status: "overlap" },
      { lineIds: [9], customerId: "b", date: range.from, mealPlanDay: 1, status: "delivery" },
    ],
  });
  expect(week.rows.map((row) => row.cells[0]?.recordKey)).toEqual(["7", "8", "9"]);
  expect(week.rows[0]?.cells[0]?.warning).toMatch(/Overlapping/);
  expect(week.rows[1]?.cells[0]?.value).toBe("");
  expect(week.rows[2]?.cells[0]?.value).toBe("1");
  expect(week.rows[2]?.cells[6]).toBeNull();
});
