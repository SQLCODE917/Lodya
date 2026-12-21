import { expect, it } from "vitest";
import { editDelivery, serviceWeek } from "./weekly-schedule.js";
import type { ServiceSchedule } from "./service-scheduling.js";

const schedule: ServiceSchedule = {
  lineId: 2,
  customerId: "r",
  firstServiceDate: "2026-12-18",
  deliveryAllowance: 7,
  skippedDates: ["2026-12-19"],
  revision: 2,
};
it("steps by seven local dates with a shared Monday across years and daylight changes", () => {
  expect(serviceWeek("2027-01-03")).toEqual({ from: "2026-12-28", through: "2027-01-04" });
  expect(serviceWeek("2027-03-15", -1)).toEqual({ from: "2027-03-08", through: "2027-03-15" });
  expect(serviceWeek("2027-03-08", 1).from).toBe("2027-03-15");
});
it("moves the first service date past skipped days and Sunday, and preserves the allocation", () => {
  expect(editDelivery(schedule, "2026-12-18", null)).toEqual({
    lineId: 2,
    customerId: "r",
    firstServiceDate: "2026-12-21",
    deliveryAllowance: 7,
    skippedDates: [],
    expectedRevision: 2,
    allocationConfirmed: true,
  });
  expect(editDelivery(schedule, "2026-12-21", null)).toMatchObject({
    skippedDates: ["2026-12-19", "2026-12-21"],
  });
  expect(editDelivery(schedule, "2026-12-19", 2)).toMatchObject({
    firstServiceDate: "2026-12-18",
    skippedDates: [],
  });
  expect(editDelivery(schedule, "2026-12-21", 3)).toMatchObject({
    firstServiceDate: "2026-12-17",
    skippedDates: ["2026-12-19"],
  });
  expect(editDelivery(schedule, "2026-12-21", 1)).toMatchObject({
    firstServiceDate: "2026-12-21",
    skippedDates: [],
  });
  expect(editDelivery(schedule, "2026-12-20", 1)).toHaveProperty("reason");
  expect(editDelivery(schedule, "2026-12-21", 8)).toHaveProperty("reason");
});
