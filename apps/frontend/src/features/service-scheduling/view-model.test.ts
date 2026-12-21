import { expect, it } from "vitest";
import { projectDemandTables, projectLinePage, projectScheduleEditor } from "./view-model.js";

const line = {
  lineId: 2,
  orderNumber: "SYNTHETIC-2",
  productName: "Meal Package",
  sku: "PACKAGE",
  quantity: 1,
  entitlement: {
    evidence: { origin: "manual", quantity: 1, rule: null, purchase: { kind: "unknown" } },
    requiresAllocation: false,
    status: "confirmed",
    days: 4,
    reason: null,
  },
  orderName: "Test Buyer",
  schedule: {
    lineId: 2,
    customerId: "recipient-b",
    firstServiceDate: "2027-01-08",
    deliveryAllowance: 4,
    skippedDates: ["2027-01-09"],
    revision: 3,
  },
} as const;
const preview = {
  customers: [
    { customerId: "recipient-a", displayName: "Recipient" },
    { customerId: "recipient-b", displayName: "Recipient" },
  ],
  lines: [line],
  demand: [
    {
      date: "2027-01-08",
      customerId: "recipient-b",
      lineIds: [2],
      mealPlanDay: 1,
      status: "delivery",
    },
  ],
} as const;

it("projects the saved recipient by local ID and shows package and day together", () => {
  expect(
    projectScheduleEditor({
      customers: preview.customers,
      lines: preview.lines,
      selectedLineId: 2,
      expectedRevision: 3,
    }),
  ).toMatchObject({
    recipients: [
      { label: "Recipient (recipient-a)", selected: false },
      { label: "Recipient (recipient-b)", selected: true },
    ],
    start: "2027-01-08",
    allowance: "4",
    skips: "2027-01-09",
  });
  expect(projectDemandTables(preview)).toEqual({
    demand: [
      {
        cells: [
          "2027-01-08",
          "Recipient (recipient-b)",
          "Day 1",
          "SYNTHETIC-2 · PACKAGE · quantity 1 · line 2",
          "Planned",
        ],
        warning: false,
      },
    ],
    unresolved: [],
  });
});

it("projects a conflict with its source lines and exposes unresolved quantities", () => {
  const tables = projectDemandTables({
    ...preview,
    lines: [
      {
        ...line,
        entitlement: {
          ...line.entitlement,
          status: "review",
          days: null,
          reason: "Allocation required",
        },
      },
    ],
    demand: [
      {
        date: "2027-01-08",
        customerId: "recipient-b",
        lineIds: [2],
        mealPlanDay: null,
        status: "overlap",
      },
    ],
  });
  expect(tables.demand[0]).toMatchObject({
    cells: expect.arrayContaining(["Overlapping schedules. Review these Order Lines."]),
    warning: true,
  });
  expect(tables.unresolved[0]?.cells).toContain("Allocation required");
});

it("pages lines and maintains the selected schedule across filters", () => {
  const last = projectLinePage({ lines: [line], page: 0, total: 1, selected: line });
  expect(last).toMatchObject({ index: 0, last: 0, count: "1–1 of 1" });
  const result = projectLinePage({ lines: [], page: 0, total: 0, selected: line });
  expect(result.count).toEqual("No matching lines");
  expect(
    projectScheduleEditor(
      {
        customers: preview.customers,
        lines: preview.lines,
        selectedLineId: 2,
        expectedRevision: 3,
      },
      result.lines,
    ).lines[0],
  ).toMatchObject({ value: "2", selected: true });
});
