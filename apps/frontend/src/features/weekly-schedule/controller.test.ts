import { expect, it } from "vitest";
import {
  decideScheduleEntitlement,
  schedulePurchaseEvidence,
  type ScheduleLine,
} from "@lodya/core";
import { scheduleOrder } from "./controller.js";

it("uses verified days and the explicitly chosen order name, retaining confirmation for manual units", () => {
  const line: ScheduleLine = {
    lineId: 11,
    orderNumber: "1001",
    orderName: "Buyer",
    otherNames: ["Recipient"],
    sku: "PLAN",
    quantity: 1,
    productName: "Monthly plan",
    schedule: null,
    entitlement: decideScheduleEntitlement(
      schedulePurchaseEvidence(
        "squarespace",
        "PLAN",
        1,
        new Map([["PLAN", { kind: "fixed", days: 30 }]]),
      ),
      { kind: "unscheduled" },
    ),
  };
  expect(scheduleOrder(line, "Recipient", "2026-12-14", "1", false)).toEqual({
    lineId: 11,
    orderRecipient: "Recipient",
    customerId: "order-line:11",
    deliveryAllowance: 30,
    firstServiceDate: "2026-12-14",
    skippedDates: [],
    expectedRevision: null,
  });
  const manual = {
    ...line,
    quantity: 3,
    entitlement: decideScheduleEntitlement(
      schedulePurchaseEvidence("manual", "PLAN", 3, new Map()),
      { kind: "unscheduled" },
    ),
  };
  expect(scheduleOrder(manual, "Buyer", "2026-12-14", "9", true)).toMatchObject({
    deliveryAllowance: 9,
    allocationConfirmed: true,
  });
});
