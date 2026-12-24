import { expect, it } from "vitest";
import {
  decideScheduleEntitlement,
  schedulePurchaseEvidence,
  type ScheduleLine,
} from "@lodya/core";
import { scheduleOrder } from "./controller.js";

it("submits the exact entered date and meal day for a new or existing recipient", () => {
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
    ),
  };
  const edit = {
    recipient: { orderRecipient: "Recipient" },
    date: "2026-12-14",
    mealPlanDay: 23,
  };
  expect(scheduleOrder(line, edit)).toEqual({
    lineId: 11,
    orderRecipient: "Recipient",
    customerId: "order-line:11",
    date: edit.date,
    mealPlanDay: 23,
    expectedRevision: null,
  });
  const schedule = { lineId: 11, customerId: "recipient", days: [], closed: false, revision: 3 };
  expect(
    scheduleOrder({ ...line, schedule }, { ...edit, recipient: { customerId: "recipient" } }),
  ).toEqual({
    lineId: 11,
    customerId: "recipient",
    date: edit.date,
    mealPlanDay: 23,
    expectedRevision: 3,
  });
});
