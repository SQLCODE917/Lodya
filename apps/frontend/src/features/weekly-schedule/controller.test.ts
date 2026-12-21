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
  const edit = {
    recipient: { orderRecipient: "Recipient" },
    start: "2026-12-14",
    allowance: "1",
    confirmed: false,
    skips: "",
  };
  expect(scheduleOrder(line, edit)).toEqual({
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
  expect(
    scheduleOrder(
      {
        ...manual,
        schedule: {
          lineId: 11,
          customerId: "recipient",
          firstServiceDate: "2026-12-14",
          deliveryAllowance: null,
          skippedDates: [],
          revision: 3,
        },
      },
      {
        ...edit,
        recipient: { customerId: "recipient" },
        allowance: "",
        skips: "2026-12-15, 2026-12-16\n2026-12-17",
      },
    ),
  ).toEqual({
    lineId: 11,
    customerId: "recipient",
    firstServiceDate: "2026-12-14",
    deliveryAllowance: null,
    skippedDates: ["2026-12-15", "2026-12-16", "2026-12-17"],
    expectedRevision: 3,
  });
  expect(
    scheduleOrder(manual, {
      ...edit,
      recipient: { orderRecipient: "Buyer" },
      allowance: "9",
      confirmed: true,
    }),
  ).toMatchObject({
    deliveryAllowance: 9,
    allocationConfirmed: true,
  });
});
