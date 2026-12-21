import { expect, it } from "vitest";
import {
  acceptSchedule,
  INITIAL_SCHEDULING_STATE,
  scheduleCommand,
  selectScheduleLine,
} from "./controller.js";

it("saves only the selected Order Line and keeps the accepted revision for retries", () => {
  const fields = {
    customerId: "recipient",
    firstServiceDate: "2027-01-08",
    allowance: "4",
    skips: "2027-01-09\n2027-01-11",
  };
  expect(scheduleCommand(INITIAL_SCHEDULING_STATE, fields)).toBeNull();

  const state = selectScheduleLine(
    {
      ...INITIAL_SCHEDULING_STATE,
      preview: {
        customers: [],
        lines: [
          {
            lineId: 2,
            orderNumber: "SYNTHETIC-2",
            productName: "Meal Package",
            sku: "PACKAGE",
            quantity: 1,
            purchase: { kind: "unknown" },
            orderName: "Test Buyer",
            schedule: null,
            unresolved: "Unconfirmed",
          },
        ],
        demand: [],
      },
    },
    2,
  );
  expect(scheduleCommand(state, fields)).toEqual({
    lineId: 2,
    customerId: "recipient",
    firstServiceDate: "2027-01-08",
    deliveryAllowance: 4,
    skippedDates: ["2027-01-09", "2027-01-11"],
    expectedRevision: null,
  });
  const saved = acceptSchedule(state, {
    lineId: 2,
    customerId: "recipient",
    firstServiceDate: "2027-01-08",
    deliveryAllowance: 4,
    skippedDates: [],
    revision: 1,
  });
  expect(scheduleCommand(saved, { ...fields, allowance: "", skips: "" })).toMatchObject({
    lineId: 2,
    deliveryAllowance: null,
    skippedDates: [],
    expectedRevision: 1,
  });
});
