import { describe, expect, it } from "vitest";
import { buildCustomerSeed, type Customer } from "./customer-days.js";
import type { PackageRule } from "./purchased-days.js";
import { buildOrderSeed } from "./order-ledger.js";
import {
  findScheduleLines,
  previewServiceDemand,
  saveServiceSchedule,
  type SaveServiceSchedule,
  type ServiceSchedule,
  type ServiceSchedulePort,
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

function orderLine(sourceRow: number, quantity = 1) {
  return {
    sourceRow,
    orderNumber: `SYNTHETIC-${sourceRow}`,
    customerEmail: "",
    firstName: "Buyer",
    lastName: "",
    billingAddress: "",
    shippingAddress: null,
    phone: "",
    createdOn: "2026-12-21T00:00:00.000Z",
    lineItemQuantity: quantity,
    lineItemProductName: "Meal package",
    lineItemSku: "PACKAGE",
    freeTastingDeliveryDate: null,
    deliveryDayNextWeek: null,
    healthyMealsDeliveryDate: null,
    recurringDeliveryAddress: null,
    recurringCustomerName: null,
    healthyMealsNote: null,
    freeTastingDueDate: null,
  };
}

function fixture(seed: readonly ServiceSchedule[] = [], acceptWrites = true) {
  const records = new Map(seed.map((schedule) => [schedule.lineId, schedule]));
  const store: ServiceSchedulePort = {
    packageRules: () => new Map(),
    list: () => [...records.values()],
    find: (id) => records.get(id) ?? null,
    save(schedule, expectedRevision) {
      expect(expectedRevision).toBe(records.get(schedule.lineId)?.revision ?? null);
      if (acceptWrites) records.set(schedule.lineId, schedule);
      return acceptWrites;
    },
  };
  const orders = {
    list: () => buildOrderSeed([orderLine(2), orderLine(3), orderLine(4, 2), orderLine(5)]),
  };
  const customers = {
    list: () => recipients,
    find: (id: string) => recipients.find((customer) => customer.customerId === id) ?? null,
  };
  return {
    store,
    save: (changes: Partial<SaveServiceSchedule> = {}) =>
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
        orders,
        customers,
        store,
      ),
    preview: (from: string, through: string) =>
      previewServiceDemand({ from, through }, orders, customers, store),
    options: () => previewServiceDemand(null, orders, customers, store),
  };
}

describe("Service Scheduling", () => {
  it("keeps one record across retries and detects a changed stale save", async () => {
    const { save, store } = fixture();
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
    expect(store.list()).toHaveLength(1);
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
      const { save, store } = fixture();
      await expect(save(changes)).resolves.toEqual({ outcome: "rejected", reason });
      expect(store.list()).toEqual([]);
    },
  );

  it("keeps both unreviewed and explicitly unconfirmed allowances unresolved", async () => {
    const { save, options, preview } = fixture();
    await expect(save({ deliveryAllowance: null })).resolves.toMatchObject({ outcome: "saved" });
    await expect(options()).resolves.toMatchObject({
      outcome: "ready",
      preview: {
        demand: [],
        lines: [
          {
            lineId: 2,
            unresolved: "Delivery allowance unconfirmed",
            schedule: { deliveryAllowance: null },
          },
          { lineId: 3, unresolved: "Recipient and entitlement unconfirmed" },
          { lineId: 4, unresolved: "Quantity allocation required for multiple purchased units" },
          { lineId: 5, unresolved: "Recipient and entitlement unconfirmed" },
        ],
      },
    });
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

it("searches by receipt, SKU, product, and confirmed recipient without hiding unclassified lines", async () => {
  const { save, options } = fixture();
  await save();
  const result = await options();
  if (result.outcome !== "ready") throw Error(result.reason);
  expect(
    findScheduleLines(result.preview, "  synthetic-4 ", "review").map((l) => l.lineId),
  ).toEqual([4]);
  expect(findScheduleLines(result.preview, "PACKAGE", "all")).toHaveLength(4);
  expect(findScheduleLines(result.preview, "meal", "review")).toHaveLength(3);
  expect(findScheduleLines(result.preview, "recipient", "confirmed").map((l) => l.lineId)).toEqual([
    2,
  ]);
  expect(findScheduleLines(result.preview, "Buyer", "review")).toHaveLength(3);
  expect(findScheduleLines(result.preview, "unmatched", "all")).toHaveLength(0);
});

it("requires confirmation for ambiguous units and never counts a balance payment", async () => {
  const { store, save, options } = fixture();
  const { customerId } = recipient(0);
  store.packageRules = () =>
    new Map<number, PackageRule>([
      [2, { kind: "payment" }],
      [4, { kind: "quantity", min: 3, max: 10 }],
    ] as const);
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
  const result = await options();
  if (result.outcome !== "ready") throw Error(result.reason);
  expect(result.preview.lines.find((l) => l.lineId === 4)).toMatchObject({
    purchase: { kind: "ambiguous" },
    unresolved: null,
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
  const { store, save, preview } = fixture();
  await save();
  store.packageRules = () => new Map<number, PackageRule>([[2, { kind: "fixed", days: 30 }]]);
  const result = await preview("2027-01-06", "2027-01-06");
  if (result.outcome !== "ready") throw Error(result.reason);
  expect(result.preview.demand[0]?.status).toBe("empty");
  expect(result.preview.lines[0]?.unresolved).toBe(
    "Saved days conflict with the purchase. Review and save the schedule again.",
  );
  for (const deliveryAllowance of [4, null]) {
    await expect(
      save({ deliveryAllowance, allocationConfirmed: true, expectedRevision: 1 }),
    ).resolves.toEqual({
      outcome: "rejected",
      reason: "This purchase grants 30 deliveries.",
    });
  }
  await expect(
    save({
      deliveryAllowance: 30,
      firstServiceDate: "2027-03-01",
      skippedDates: [],
      expectedRevision: 1,
    }),
  ).resolves.toMatchObject({ outcome: "saved" });
  await expect(preview("2027-02-27", "2027-03-01")).resolves.toMatchObject({
    preview: { demand: [{ status: "empty" }, { status: "sunday" }, { mealPlanDay: 1 }] },
  });
});

it("puts exact order numbers and line IDs ahead of partial matches on other pages", async () => {
  const { options } = fixture();
  const result = await options();
  if (result.outcome !== "ready") throw Error(result.reason);
  const sample = result.preview.lines[0];
  if (!sample) throw Error("Missing sample line");
  const lines = Array.from({ length: 100 }, (_, i) => ({
    ...sample,
    lineId: 100 + i,
    orderNumber: String(912300 + i),
  }));
  lines.push({ ...sample, lineId: 200, orderNumber: "123" });
  expect(
    findScheduleLines({ ...result.preview, lines }, "123", "review")
      .slice(0, 2)
      .map((line) => line.lineId),
  ).toEqual([200, 123]);
});
