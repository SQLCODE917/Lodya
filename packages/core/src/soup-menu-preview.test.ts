import { expect, it, vi } from "vitest";
import { buildCustomerSeed } from "./customer-days.js";
import { buildOrderSeed } from "./order-ledger.js";
import { buildRecipeSeed } from "./recipe-seed.js";
import { decideScheduleEntitlement, schedulePurchaseEvidence } from "./purchased-days.js";
import type { ScheduleLine, ServiceSchedule } from "./service-scheduling.js";
import {
  previewSoupMenu,
  type SoupMenuQuery,
  type SoupMenuPairQuery,
} from "./soup-menu-preview.js";

const [customer] = buildCustomerSeed([
  {
    sourceRow: 2,
    displayName: "Recipient",
    days: {
      monday: null,
      tuesday: null,
      wednesday: null,
      thursday: null,
      friday: 7,
      saturday: null,
      sunday: null,
      nextMonday: null,
    },
  },
]);

const orders = buildOrderSeed(
  [2, 3].map((sourceRow) => ({
    sourceRow,
    orderNumber: `TEST-${sourceRow}`,
    customerEmail: "",
    firstName: "Buyer",
    lastName: "",
    billingAddress: "",
    shippingAddress: null,
    phone: "",
    lineItemQuantity: 1,
    lineItemProductName: "Synthetic package",
    lineItemSku: "TEST",
    freeTastingDeliveryDate: null,
    deliveryDayNextWeek: null,
    healthyMealsDeliveryDate: null,
    createdOn: "2026-12-21T12:00:00.000Z",
    recurringDeliveryAddress: null,
    recurringCustomerName: null,
    healthyMealsNote: null,
    freeTastingDueDate: null,
  })),
);

const recipes = buildRecipeSeed(
  ["Week One", "Week Two", "Shared"].map((name, index) => ({
    sourceRow: index + 2,
    chineseDishName: null,
    rawIngredient: null,
    rawAmount: null,
    cookedIngredient: null,
    cookedAmount: null,
    chineseNote: null,
    englishDishName: name,
    englishRawIngredient: "Ingredient",
    englishAmount: null,
    englishNote: null,
  })),
).seed.recipes;

function recipeKey(index: number) {
  const recipe = recipes[index];
  if (recipe === undefined) throw new Error("Missing synthetic Recipe.");
  return recipe.sourceKey;
}

const date = "2027-01-08";
const query: SoupMenuQuery = {
  lineId: 2,
  date,
  weekTwoStart: date,
  weekOneConfirmed: false,
  portions: 2,
  weekOneRecipeKeys: [recipeKey(0), recipeKey(2)],
  weekTwoRecipeKeys: [recipeKey(2), recipeKey(1)],
};

const schedule: ServiceSchedule = {
  lineId: 2,
  customerId: "customer:2",
  firstServiceDate: date,
  deliveryAllowance: 2,
  skippedDates: ["2027-01-09"],
  revision: 1,
};

function runPreview(
  input: SoupMenuQuery | SoupMenuPairQuery,
  subscribed: readonly ServiceSchedule[],
  readOrders = () => orders,
) {
  const lines = (): ScheduleLine[] =>
    readOrders().flatMap((order) =>
      order.lines.map((line) => {
        const schedule = subscribed.find((entry) => entry.lineId === line.sourceRow) ?? null;
        return {
          lineId: line.sourceRow,
          orderNumber: order.orderNumber,
          orderName: order.firstName,
          sku: line.sku,
          productName: line.productName,
          quantity: line.quantity,
          schedule,
          entitlement: decideScheduleEntitlement(
            schedulePurchaseEvidence("manual", line.sku, line.quantity, new Map()),
            schedule === null
              ? { kind: "unscheduled" }
              : { kind: "saved", allowance: schedule.deliveryAllowance },
          ),
        };
      }),
    );
  return previewSoupMenu(
    input,
    {
      list: () =>
        customer === undefined
          ? []
          : [customer, { ...customer, customerId: "customer:3", firstSourceRow: 3 }],
    },
    {
      candidates: (through) =>
        lines().filter(
          ({ schedule }) =>
            schedule !== null &&
            schedule.deliveryAllowance !== null &&
            schedule.firstServiceDate <= through,
        ),
      exact: (ids) =>
        ids.length === 0 ? [] : lines().filter(({ lineId }) => ids.includes(lineId)),
    },
    { list: () => [...recipes].reverse() },
  );
}

function preview(
  changes: Partial<SoupMenuQuery>,
  subscribed: readonly ServiceSchedule[] = [schedule],
) {
  return runPreview({ ...query, ...changes }, subscribed);
}

it("chooses the first eligible Recipe by source order for a Week 2 Day 1 delivery", async () => {
  await expect(preview({})).resolves.toEqual({
    outcome: "ready",
    draft: {
      date,
      customerId: "customer:2",
      recipient: "Recipient",
      mealPlanDay: 1,
      week: 2,
      portions: 2,
      recipe: { key: recipeKey(1), name: "Week Two" },
      issue: null,
    },
  });
  await expect(preview({ weekTwoRecipeKeys: [recipeKey(2)] })).resolves.toMatchObject({
    draft: { week: 2, recipe: { name: "Shared" } },
  });
  await expect(
    preview({
      weekOneConfirmed: true,
      weekTwoStart: "2027-01-09",
      weekOneRecipeKeys: [recipeKey(2)],
    }),
  ).resolves.toMatchObject({
    draft: { week: 1, recipe: { name: "Shared" } },
  });
});

it.each([
  [{ weekTwoStart: null }, "Menu week is unclassified for this date."],
  [{ weekTwoStart: "2027-01-07" }, "Menu week is unclassified for this date."],
  [{ weekTwoStart: "2027-01-09" }, "Menu week is unclassified for this date."],
  [{ weekOneConfirmed: true }, "Week 1 confirmation conflicts with the Week 2 start."],
  [{ portions: null }, "Soup portions are unconfirmed. Enter a positive whole number."],
  [{ portions: -1 }, "Soup portions are unconfirmed. Enter a positive whole number."],
  [{ weekTwoRecipeKeys: ["unknown"] }, "No approved soup Recipe for Week 2."],
] satisfies [Partial<SoupMenuQuery>, string][])(
  "explains the missing choice for %o",
  async (input, issue) => {
    await expect(preview(input)).resolves.toMatchObject({
      outcome: "ready",
      draft: { recipe: null, issue },
    });
  },
);

it("rejects unresolved or excluded deliveries before picking a Recipe", async () => {
  await expect(preview({ lineId: 999 })).resolves.toMatchObject({
    reason: "Choose an existing Order Line.",
  });
  await expect(preview({ weekTwoStart: "2027-01-32" })).resolves.toMatchObject({
    reason: "Enter a valid Week 2 start date.",
  });
  await expect(preview({ date: "2027-02-30" })).resolves.toMatchObject({
    reason: "Enter both dates for the demand preview.",
  });
  await expect(preview({ lineId: 3 })).resolves.toMatchObject({
    reason: "Recipient and entitlement unconfirmed",
  });
  await expect(preview({ date: "2027-01-09" })).resolves.toMatchObject({
    reason: "The selected delivery is skipped on this Service Date.",
  });
  await expect(preview({ date: "2027-01-12" })).resolves.toMatchObject({
    reason: "No confirmed delivery for this Order Line on this Service Date.",
  });
  await expect(preview({}, [schedule, { ...schedule, lineId: 3 }])).resolves.toMatchObject({
    reason: "Overlapping schedules require review for this Service Date.",
  });
});

const pair: SoupMenuPairQuery = {
  date,
  first: { lineId: 2, weekTwoStart: null, weekOneConfirmed: true, portions: 2 },
  second: { lineId: 3, weekTwoStart: date, weekOneConfirmed: false, portions: 3 },
  weekOneRecipeKeys: query.weekOneRecipeKeys,
  weekTwoRecipeKeys: query.weekTwoRecipeKeys,
};

const subscriptions = [schedule, { ...schedule, lineId: 3, customerId: "customer:3" }];

it("reads the selected date's demand once and identifies both distinct recipients", async () => {
  const readOrders = vi.fn(() => orders);
  await expect(runPreview(pair, subscriptions, readOrders)).resolves.toMatchObject({
    outcome: "pair",
    drafts: [
      { customerId: "customer:2", week: 1 },
      { customerId: "customer:3", week: 2 },
    ],
    totals: [{ recipe: { key: recipeKey(2) }, portions: 5 }],
  });
  expect(readOrders).toHaveBeenCalledTimes(1);
});

it("rejects duplicate lines, a missing delivery, same-week evidence, and a shared sum beyond safe integers", async () => {
  await expect(runPreview({ ...pair, second: pair.first }, subscriptions)).resolves.toEqual({
    outcome: "rejected",
    reason: "Choose two different Order Lines.",
  });
  await expect(runPreview(pair, [schedule])).resolves.toEqual({
    outcome: "rejected",
    reason: "Second recipient. Recipient and entitlement unconfirmed",
  });
  await expect(
    runPreview(
      {
        ...pair,
        second: { ...pair.second, weekTwoStart: null, weekOneConfirmed: true },
      },
      subscriptions,
    ),
  ).resolves.toEqual({
    outcome: "rejected",
    reason: "Confirm different Menu Weeks for the two recipients.",
  });
  await expect(
    runPreview(
      {
        ...pair,
        first: { ...pair.first, portions: Number.MAX_SAFE_INTEGER },
      },
      subscriptions,
    ),
  ).resolves.toEqual({
    outcome: "rejected",
    reason: "The shared soup portion total exceeds the supported whole number range.",
  });
});
