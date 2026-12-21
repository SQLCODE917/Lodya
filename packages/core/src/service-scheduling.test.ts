import { describe, expect, it } from "vitest";
import { buildCustomerSeed, type Customer } from "./customer-days.js";
import {
  decideScheduleEntitlement,
  schedulePurchaseEvidence,
  type PackageRule,
} from "./purchased-days.js";
import {
  previewServiceDemand,
  saveServiceSchedule,
  type SaveServiceSchedule,
  type ServiceSchedule,
  type ServiceSchedulePort,
  type ScheduleLine,
} from "./service-scheduling.js";

const recipients = buildCustomerSeed([
  {
    sourceRow: 2,
    displayName: "Recipient",
    days: {
      monday: null,
      tuesday: null,
      wednesday: null,
      thursday: null,
      friday: 8,
      saturday: null,
      sunday: null,
      nextMonday: null,
    },
  },
  {
    sourceRow: 3,
    displayName: "Recipient",
    days: {
      monday: null,
      tuesday: null,
      wednesday: null,
      thursday: null,
      friday: 9,
      saturday: null,
      sunday: null,
      nextMonday: null,
    },
  },
]);
function recipient(index: number): Customer {
  const customer = recipients[index];
  if (customer === undefined) throw new Error("Synthetic recipient fixture is missing.");
  return customer;
}

function fixture(seed: readonly ServiceSchedule[] = [], acceptWrites = true) {
  const records = new Map(seed.map((schedule) => [schedule.lineId, schedule]));
  const rules = new Map<string, PackageRule>();
  const store: ServiceSchedulePort = {
    save(schedule, expectedRevision) {
      expect(expectedRevision).toBe(records.get(schedule.lineId)?.revision ?? null);
      if (acceptWrites) records.set(schedule.lineId, schedule);
      return acceptWrites;
    },
  };
  const customers = {
    list: () => recipients,
    find: (id: string) => recipients.find((customer) => customer.customerId === id) ?? null,
  };
  const discover = (): ScheduleLine[] =>
    [2, 3, 4, 5].map((lineId) => {
      const quantity = lineId === 4 ? 2 : 1;
      const sku = `PACKAGE-${lineId}`;
      const schedule = records.get(lineId) ?? null;
      return {
        lineId,
        sku,
        quantity,
        schedule,
        orderNumber: `SYNTHETIC-${lineId}`,
        orderName: "Buyer",
        productName: "Meal package",
        entitlement: decideScheduleEntitlement(
          schedulePurchaseEvidence("squarespace", sku, quantity, rules),
          schedule === null
            ? { kind: "unscheduled" }
            : { kind: "saved", allowance: schedule.deliveryAllowance },
        ),
      };
    });
  return {
    records,
    rules,
    save: (changes: Partial<SaveServiceSchedule> = {}, currentMonday?: string) =>
      saveServiceSchedule(
        {
          lineId: 2,
          customerId: recipient(0).customerId,
          firstServiceDate: "2027-01-06",
          deliveryAllowance: 4,
          skippedDates: ["2027-01-09"],
          expectedRevision: null,
          ...changes,
        },
        { exact: (ids) => discover().filter((line) => ids.includes(line.lineId)) },
        customers,
        store,
        currentMonday,
      ),
    preview: (from: string, through: string) =>
      previewServiceDemand({ from, through }, customers, {
        candidates: (end) =>
          discover().filter(
            ({ schedule }) =>
              schedule !== null &&
              schedule.deliveryAllowance !== null &&
              schedule.firstServiceDate <= end,
          ),
      }),
    discover,
  };
}

describe("Service Scheduling", () => {
  it("keeps one record across retries and detects a changed stale save", async () => {
    const { save, records } = fixture();
    const saved = await save({ skippedDates: ["2027-01-12", "2027-01-09", "2027-01-09"] });
    expect(saved).toMatchObject({
      outcome: "saved",
      schedule: { revision: 1, skippedDates: ["2027-01-09", "2027-01-12"] },
    });
    await expect(save({ skippedDates: ["2027-01-09", "2027-01-12"] })).resolves.toEqual(saved);
    await expect(save({ deliveryAllowance: 5 })).resolves.toEqual({
      outcome: "rejected",
      reason: "This schedule changed. Reload it before saving.",
    });
    expect(records.size).toBe(1);
    await expect(save({ expectedRevision: 1, deliveryAllowance: 5 })).resolves.toMatchObject({
      outcome: "saved",
      schedule: { revision: 2, deliveryAllowance: 5 },
    });
    await expect(fixture([], false).save()).resolves.toMatchObject({
      outcome: "rejected",
      reason: "This schedule changed. Reload it before saving.",
    });
  });

  it.each([
    [{ lineId: 999 }, "Choose an existing Order Line."],
    [{ customerId: "missing" }, "Choose an existing Customer."],
    [
      { firstServiceDate: "2027-01-10" },
      "Choose a first Service Date from Monday through Saturday.",
    ],
    [
      { firstServiceDate: "2027-02-29" },
      "Choose a first Service Date from Monday through Saturday.",
    ],
    [
      { firstServiceDate: "0000-01-01" },
      "Choose a first Service Date from Monday through Saturday.",
    ],
    [
      { skippedDates: ["2027-01-06"] },
      "Enter skipped dates after the first Service Date, from Monday through Saturday.",
    ],
    [
      { skippedDates: ["2027-01-10"] },
      "Enter skipped dates after the first Service Date, from Monday through Saturday.",
    ],
    [
      { skippedDates: ["2027-05-33"] },
      "Enter skipped dates after the first Service Date, from Monday through Saturday.",
    ],
    [
      { deliveryAllowance: 0 },
      "Enter a positive whole number of confirmed deliveries or leave it blank.",
    ],
    [
      { deliveryAllowance: 1.5 },
      "Enter a positive whole number of confirmed deliveries or leave it blank.",
    ],
    [{ lineId: 4 }, "Quantity allocation required for multiple purchased units"],
  ] satisfies [Partial<SaveServiceSchedule>, string][])(
    "rejects %o without writing",
    async (changes, reason) => {
      const { save, records } = fixture();
      await expect(save(changes)).resolves.toEqual({ outcome: "rejected", reason });
      expect(records.size).toBe(0);
    },
  );

  it("keeps both unreviewed and explicitly unconfirmed allowances unresolved", async () => {
    const { save, discover, preview } = fixture();
    await expect(save({ deliveryAllowance: null })).resolves.toMatchObject({ outcome: "saved" });
    expect(discover()).toMatchObject([
      {
        lineId: 2,
        entitlement: { status: "review", reason: "Delivery allowance unconfirmed" },
        schedule: { deliveryAllowance: null },
      },
      {
        lineId: 3,
        entitlement: { status: "review", reason: "Recipient and entitlement unconfirmed" },
      },
      {
        lineId: 4,
        entitlement: {
          status: "review",
          reason: "Quantity allocation required for multiple purchased units",
        },
      },
      {
        lineId: 5,
        entitlement: { status: "review", reason: "Recipient and entitlement unconfirmed" },
      },
    ]);
    await expect(preview("2027-01-06", "2027-01-06")).resolves.toMatchObject({
      preview: { demand: [{ status: "empty" }] },
    });
  });

  it("withholds overlapping deliveries for one identity and keeps the other identity", async () => {
    const { save, preview } = fixture();
    await save();
    await save({
      lineId: 3,
      firstServiceDate: "2027-01-08",
      deliveryAllowance: 1,
      skippedDates: [],
    });
    await save({
      lineId: 5,
      customerId: recipient(1).customerId,
      firstServiceDate: "2027-01-08",
      deliveryAllowance: 1,
      skippedDates: [],
    });
    await expect(preview("2027-01-08", "2027-01-11")).resolves.toMatchObject({
      preview: {
        demand: [
          {
            date: "2027-01-08",
            status: "overlap",
            customerId: recipient(0).customerId,
            lineIds: [2, 3],
            mealPlanDay: null,
          },
          {
            date: "2027-01-08",
            status: "delivery",
            customerId: recipient(1).customerId,
            lineIds: [5],
            mealPlanDay: 1,
          },
          { date: "2027-01-09", status: "skipped", lineIds: [2], mealPlanDay: null },
          { date: "2027-01-10", status: "sunday" },
          { date: "2027-01-11", status: "delivery", lineIds: [2], mealPlanDay: 4 },
        ],
      },
    });
    await save({
      lineId: 3,
      expectedRevision: 1,
      firstServiceDate: "2027-01-12",
      deliveryAllowance: 1,
      skippedDates: [],
    });
    await expect(preview("2027-01-08", "2027-01-08")).resolves.toMatchObject({
      preview: {
        demand: [
          { status: "delivery", lineIds: [2], mealPlanDay: 3 },
          { status: "delivery", lineIds: [5], mealPlanDay: 1 },
        ],
      },
    });
  });

  it("keeps the delivery ordinal across years and skips after exhaustion", async () => {
    const { save, preview } = fixture();
    await save({
      firstServiceDate: "2026-12-26",
      deliveryAllowance: 7,
      skippedDates: ["2026-12-30", "2026-12-31", "2027-01-06"],
    });
    await expect(preview("2027-01-02", "2027-01-06")).resolves.toMatchObject({
      preview: {
        demand: [
          { date: "2027-01-02", mealPlanDay: 5 },
          { date: "2027-01-03", status: "sunday" },
          { date: "2027-01-04", mealPlanDay: 6 },
          { date: "2027-01-05", mealPlanDay: 7 },
          { date: "2027-01-06", status: "empty" },
        ],
      },
    });
  });

  it("rejects invalid and oversized date ranges", async () => {
    const { preview } = fixture();
    await expect(preview("", "2027-01-06")).resolves.toMatchObject({
      outcome: "rejected",
      reason: "Enter both dates for the demand preview.",
    });
    await expect(preview("2027-01-07", "2027-01-06")).resolves.toMatchObject({
      outcome: "rejected",
      reason: "Choose an inclusive date range of 1 to 31 days.",
    });
    await expect(preview("2027-01-01", "2027-02-01")).resolves.toMatchObject({
      outcome: "rejected",
    });
  });
});

it("requires confirmation for ambiguous units and never counts a balance payment", async () => {
  const { rules, save, discover } = fixture();
  const { customerId } = recipient(0);
  rules.set("PACKAGE-2", { kind: "payment" });
  rules.set("PACKAGE-4", { kind: "quantity", min: 3, max: 10 });
  await expect(save()).resolves.toEqual({
    outcome: "rejected",
    reason: "Balance payments grant no additional deliveries.",
  });
  await expect(save({ lineId: 4 })).resolves.toEqual({
    outcome: "rejected",
    reason: "Quantity allocation required for multiple purchased units",
  });
  await expect(save({ lineId: 4, allocationConfirmed: true })).resolves.toMatchObject({
    outcome: "saved",
    schedule: { customerId, deliveryAllowance: 4 },
  });
  expect(discover().find((l) => l.lineId === 4)).toMatchObject({
    entitlement: { evidence: { purchase: { kind: "ambiguous" } }, status: "confirmed", days: 4 },
  });
});

it("checks the 40-day limit and carries Day 27 into the next demand window", async () => {
  const { save, preview } = fixture();
  await expect(save({ deliveryAllowance: 41 })).resolves.toEqual({
    outcome: "rejected",
    reason: "Confirm at most 40 deliveries.",
  });
  for (const [lineId, deliveryAllowance, index] of [
    [2, 30, 0],
    [3, 40, 1],
  ] as const)
    await save({
      lineId,
      deliveryAllowance,
      customerId: recipient(index).customerId,
      firstServiceDate: "2027-01-04",
    });
  const result = await preview("2027-02-04", "2027-02-20");
  if (result.outcome !== "ready") throw Error(result.reason);
  for (const [id, days, end] of [
    [2, 30, "2027-02-08"],
    [3, 40, "2027-02-19"],
  ] as const) {
    const deliveries = result.preview.demand.filter((d) => d.lineIds.includes(id));
    expect(deliveries[0]?.mealPlanDay).toBe(27);
    expect(deliveries.at(-1)).toMatchObject({ date: end, mealPlanDay: days });
  }
});

it("keeps purchased days independent of the chosen start and rejects a second count", async () => {
  const { rules, save, preview } = fixture();
  rules.set("PACKAGE-2", { kind: "fixed", days: 30 });
  await expect(save({ deliveryAllowance: null })).resolves.toEqual({
    outcome: "rejected",
    reason: "This purchase grants 30 deliveries.",
  });
  await expect(
    save({ deliveryAllowance: 30, firstServiceDate: "2027-03-01", skippedDates: [] }),
  ).resolves.toMatchObject({ outcome: "saved" });
  await expect(preview("2027-02-27", "2027-03-01")).resolves.toMatchObject({
    preview: { demand: [{ status: "empty" }, { status: "sunday" }, { mealPlanDay: 1 }] },
  });
});

it("rejects invented order names and recipient IDs before creating a schedule", async () => {
  const { save, records } = fixture();
  expect(await save({ orderRecipient: "Invented", customerId: "order-line:2" })).toEqual({
    outcome: "rejected",
    reason: "Choose a recipient name from this Order.",
  });
  expect(await save({ orderRecipient: "Buyer", customerId: "order-line:3" })).toEqual({
    outcome: "rejected",
    reason: "Choose a recipient name from this Order.",
  });
  expect(records.size).toBe(0);
  expect(await save({ orderRecipient: "Buyer", customerId: "order-line:2" })).toMatchObject({
    outcome: "saved",
    schedule: { customerId: "order-line:2" },
  });
});

it("protects past service even when a current cell would move Day 1 back", async () => {
  const { save, records } = fixture();
  const denied = {
    outcome: "rejected",
    reason: "Previous weeks are read-only. Choose the current week or a future week.",
  };
  const monday = "2027-01-11";
  await expect(save({}, monday)).resolves.toEqual(denied);
  expect(records.size).toBe(0);
  await save({}, "2027-01-04");
  for (const change of [
    { firstServiceDate: monday, skippedDates: [] },
    { deliveryAllowance: 3 },
    { customerId: recipient(1).customerId },
    { skippedDates: [] },
  ]) {
    await expect(save({ expectedRevision: 1, ...change }, monday)).resolves.toEqual(denied);
  }
  await expect(
    save({ expectedRevision: 1, skippedDates: ["2027-01-09", monday] }, monday),
  ).resolves.toMatchObject({ outcome: "saved", schedule: { revision: 2 } });
});
