import { expect, it } from "vitest";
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
    setClosed({ lineId, closed, expectedRevision }) {
      const previous = records.get(lineId);
      if (!acceptWrites || previous?.revision !== expectedRevision) return false;
      records.set(lineId, { ...previous, closed, revision: expectedRevision + 1 });
      return true;
    },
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
          Math.max(0, ...(schedule?.days.map((day) => day.mealPlanDay ?? 0) ?? [])),
        ),
        otherNames: ["Recipient"],
      };
    });
  return {
    records,
    rules,
    save: (changes: Partial<SaveServiceSchedule> = {}, today = "2027-01-06") =>
      saveServiceSchedule(
        {
          lineId: 2,
          customerId: recipient(0).customerId,
          date: "2027-01-06",
          mealPlanDay: 23,
          expectedRevision: null,
          ...changes,
        },
        { exact: (ids) => discover().filter((line) => ids.includes(line.lineId)) },
        customers,
        store,
        today,
      ),
    close: (lineId: number, expectedRevision: number, closed = true) =>
      saveServiceSchedule(
        { lineId, expectedRevision, closed },
        { exact: (ids) => discover().filter((line) => ids.includes(line.lineId)) },
        customers,
        store,
        "2027-01-06",
      ),
    preview: (today = "2027-01-06", from = "2027-01-04", through = "2027-01-11") =>
      previewServiceDemand(
        { from, through },
        customers,
        { candidates: () => discover().filter((line) => line.schedule) },
        today,
      ),
  };
}

it("records a mid-plan day with no package, no inferred dates and no separate history write", async () => {
  const { records, save, preview } = fixture();
  const saved = await save();
  expect(saved).toEqual({
    outcome: "saved",
    schedule: {
      lineId: 2,
      customerId: "customer:2",
      closed: false,
      revision: 1,
      days: [{ date: "2027-01-06", mealPlanDay: 23, skipped: false }],
    },
  });
  expect(await save()).toEqual(saved);
  expect(await preview()).toMatchObject({
    preview: {
      lines: [{ entitlement: { status: "review" } }],
      demand: [{ date: "2027-01-06", mealPlanDay: 23, lineId: 2 }],
    },
  });
  expect(await preview("2027-01-07")).toMatchObject({
    preview: { today: "2027-01-07", demand: [], lines: [{ schedule: records.get(2) }] },
  });
  expect(await save({ expectedRevision: 1, mealPlanDay: null }, "2027-01-07")).toEqual({
    outcome: "rejected",
    reason: "Past deliveries are read-only.",
  });
  expect(
    await save({ expectedRevision: 1, date: "2027-01-08", mealPlanDay: 24 }, "2027-01-07"),
  ).toMatchObject({ schedule: { revision: 2 } });
  expect(records.get(2)?.days[0]?.mealPlanDay).toBe(23);
});

it("rejects stale changes and accepts a repeated clear without moving meals twice", async () => {
  const { save, records } = fixture();
  await save();
  const skip = { mealPlanDay: null, expectedRevision: 1 };
  const result = await save(skip);
  expect(result).toMatchObject({
    schedule: { revision: 2, days: [{ skipped: true }, { date: "2027-01-07", mealPlanDay: 23 }] },
  });
  expect(await save(skip)).toEqual(result);
  const stale = { outcome: "rejected", reason: "This schedule changed. Reload it before saving." };
  expect(await save({ expectedRevision: 1 })).toEqual(stale);
  expect(records.get(2)?.revision).toBe(2);
  expect(await fixture([], false).save()).toEqual(stale);
  expect(await save({ customerId: "customer:3", expectedRevision: 2 })).toEqual({
    outcome: "rejected",
    reason: "This schedule belongs to a different Customer.",
  });
});

it("requires order-backed names and valid dates, ranges and numbers", async () => {
  const { save, preview, records } = fixture();
  for (const [change, reason] of [
    [{ lineId: 9 }, "Choose an existing Order Line."],
    [{ customerId: "bad" }, "Choose an existing Customer."],
    [{ orderRecipient: "Buyer" }, "Choose a recipient name from this Order."],
    [
      { orderRecipient: "Other", customerId: "order-line:2" },
      "Choose a recipient name from this Order.",
    ],
    [{ date: "2027-01-05" }, "Past deliveries are read-only."],
    [{ date: "2027-01-10" }, "Choose Monday through Saturday."],
    [{ date: "0000-01-01" }, "Choose Monday through Saturday."],
    [{ date: "2027-02-29" }, "Choose Monday through Saturday."],
    [{ mealPlanDay: null }, "Choose a scheduled delivery to skip."],
    ...[1.2, 0, 41].map(
      (mealPlanDay) => [{ mealPlanDay }, "Enter a meal day from 1 to 40."] as const,
    ),
  ] as const)
    expect(await save(change)).toEqual({ outcome: "rejected", reason });
  expect(records.size).toBe(0);
  expect(await preview(undefined, "bad")).toEqual({
    outcome: "rejected",
    reason: "Enter both dates for the demand preview.",
  });
  for (const from of ["2026-11-01", "2027-01-12"])
    expect(await preview(undefined, from)).toEqual({
      outcome: "rejected",
      reason: "Choose an inclusive date range of 1 to 31 days.",
    });
  expect(await save({ orderRecipient: "Buyer", customerId: "order-line:2" })).toMatchObject({
    outcome: "saved",
  });
});

it("keeps namesakes separate and withholds only conflicting deliveries", async () => {
  const { save, preview } = fixture();
  await save();
  await save({ lineId: 3 });
  await save({ lineId: 4, customerId: "customer:3" });
  await save({ date: "2027-01-08", mealPlanDay: 24, expectedRevision: 1 });
  expect(await preview()).toMatchObject({
    preview: {
      overlaps: [{ date: "2027-01-06", lineIds: [2, 3] }],
      demand: [
        { lineId: 4, mealPlanDay: 23, customerId: "customer:3" },
        { lineId: 2, mealPlanDay: 24 },
      ],
    },
  });
});

it("validates verified days, payment and changed rules without rewriting saved entries", async () => {
  const { rules, save, preview, records } = fixture();
  rules.set("PACKAGE-2", { kind: "fixed", days: 30 });
  rules.set("PACKAGE-3", { kind: "payment" });
  expect(await save({ lineId: 3 })).toEqual({
    outcome: "rejected",
    reason: "Balance payments grant no additional deliveries.",
  });
  expect(await save({ mealPlanDay: 31 })).toEqual({
    outcome: "rejected",
    reason: "Enter a meal day from 1 to 30.",
  });
  await save({ mealPlanDay: 30 });
  expect(await preview()).toMatchObject({ preview: { demand: [{ mealPlanDay: 30 }] } });
  rules.set("PACKAGE-2", { kind: "fixed", days: 7 });
  expect(await preview()).toMatchObject({
    preview: { demand: [], lines: [{ entitlement: { status: "conflict", days: 7 } }] },
  });
  expect(records.get(2)?.days[0]?.mealPlanDay).toBe(30);
  await save({ mealPlanDay: 7, expectedRevision: 1 });
  expect(await preview()).toMatchObject({ preview: { demand: [{ mealPlanDay: 7 }] } });
});

it("carries open lines by purchase, without inventing dates or changing demand", async () => {
  const { save, preview, close, records } = fixture();
  expect(await close(2, 1)).toEqual({
    outcome: "rejected",
    reason: "This purchase has no schedule.",
  });
  await save();
  await save({ lineId: 3, customerId: "customer:3", date: "2027-01-07" });
  const later = () => preview("2027-01-06", "2027-01-18", "2027-01-25");
  expect(await later()).toMatchObject({
    preview: { lines: [{ lineId: 2 }, { lineId: 3 }], demand: [] },
  });
  expect(await preview("2027-02-01", "2027-01-18", "2027-01-25")).toMatchObject({
    preview: { lines: [] },
  });
  expect(await preview("2026-12-28", "2026-12-28", "2027-01-04")).toMatchObject({
    preview: { lines: [] },
  });
  expect(await close(2, 1)).toMatchObject({ schedule: { closed: true, revision: 2 } });
  expect(await later()).toMatchObject({ preview: { lines: [{ lineId: 3 }], demand: [] } });
  expect(await preview()).toMatchObject({ preview: { demand: [{ lineId: 2 }, { lineId: 3 }] } });
  expect(await save({ expectedRevision: 1, mealPlanDay: 24 })).toMatchObject({
    outcome: "rejected",
  });
  expect(await save({ expectedRevision: 2, mealPlanDay: 24 })).toMatchObject({
    schedule: { revision: 3, closed: true },
  });
  expect(await close(2, 2, false)).toMatchObject({ outcome: "rejected" });
  const copy = fixture([...records.values()], false);
  expect(await copy.close(2, 3, false)).toMatchObject({ outcome: "rejected" });
  expect(await close(2, 3, false)).toMatchObject({ schedule: { closed: false, revision: 4 } });
  expect(await later()).toMatchObject({
    preview: { lines: [{ lineId: 2 }, { lineId: 3 }], demand: [] },
  });
});
