import { deriveFreeTastings, deriveHealthyMeals } from "@lodya/core";
import { expect, it } from "vitest";
import { fetchOrders } from "../../../../apps/backend/src/orders/squarespace.js";
import { openDatabase } from "../../../../apps/backend/src/sqlite/open-database.js";
import { SqliteOrderIntake } from "../../../../apps/backend/src/sqlite/order-intake.js";
import { SqliteOrderLedger } from "../../../../apps/backend/src/sqlite/order-ledger.js";
import { exampleOrder } from "../../fixtures/squarespace/variations.mjs";
import { kitchen, provider } from "./kitchen.mjs";

it("keeps the disputed Healthy Meal visible and excludes the one-day purchase from Free Tastings after restart", async () => {
  const { databasePath } = await kitchen();
  const source = provider({ orders: [exampleOrder(202), exampleOrder(301), exampleOrder(302)] });
  {
    using db = await openDatabase(databasePath);
    const store = new SqliteOrderIntake(db);
    expect(await fetchOrders(store, source, "full")).toMatchObject({
      added: 3,
      errors: [],
      warnings: ["response 1 result[0]: lineItems[0].deliveryDayNextWeek: conflicting answers"],
    });
    expect(store.lastSync()).toBeGreaterThan(0);
  }
  using db = await openDatabase(databasePath);
  expect(await fetchOrders(new SqliteOrderIntake(db), source, "full")).toMatchObject({
    existing: 3,
    errors: [],
    warnings: [],
  });
  const ledger = new SqliteOrderLedger(db);
  const filters = {
    load: () => ({
      healthyMealSkus: ["PHYSICAL-1"],
      freeTastingSkus: ["TASTE-FREE"],
      oneDayTastingSkus: ["TASTE-DAY"],
      planningDateFrom: "2026-02-09",
      planningDateTo: "2026-02-16",
    }),
  };
  expect(await deriveHealthyMeals(ledger, filters)).toMatchObject([
    { orderNumber: "202", healthyMealsDeliveryDate: null },
    { orderNumber: "202", healthyMealsDeliveryDate: "2026-02-16" },
    { orderNumber: "301", healthyMealsDeliveryDate: "2026-02-16" },
  ]);
  expect(await deriveFreeTastings(ledger, filters, "2026-02-16")).toMatchObject([
    { orderNumber: "301", freeTastingDeliveryDate: "2026-02-21" },
  ]);
  expect(
    ledger.page().orders.find((o) => o.orderNumber === "302")?.lines[0]?.freeTastingDeliveryDate,
  ).toBe("2026-02-28");
  expect(await deriveFreeTastings(ledger, filters, "2026-02-23")).toEqual([]);
});

it("issues one warning for each disputed field and retains the original answers", async () => {
  const order = exampleOrder(302);
  for (const day of [" Monday ", "Thursday", "Thursday"])
    order.lineItems[0].customizations.push({ label: "Delivery Day Next Week", value: day });
  for (const date of ["2026-03-01", "2026-03-02"])
    order.lineItems[0].customizations.push({ label: "送餐日期 Meal Delivery Date", value: date });
  using db = await openDatabase((await kitchen()).databasePath);
  const store = new SqliteOrderIntake(db);
  expect(await fetchOrders(store, provider({ orders: [order] }), "full")).toMatchObject({
    added: 1,
    errors: [],
    warnings: [
      "response 1 result[0]: lineItems[0].deliveryDayNextWeek: conflicting answers",
      "response 1 result[0]: lineItems[0].freeTastingDeliveryDate: conflicting answers",
    ],
  });
  expect(new SqliteOrderLedger(db).page().orders[0]?.lines[0]).toMatchObject({
    deliveryDayNextWeek: null,
    healthyMealsDeliveryDate: null,
    freeTastingDeliveryDate: null,
  });
  expect(
    JSON.parse(String(db.prepare("SELECT body FROM squarespace_responses").get()?.body)).result,
  ).toEqual([order]);
});

it.each([
  ["checkout", "Delivery Day Next Week", "private invalid choice", "deliveryDayNextWeek"],
  ["line", "Delivery Day Next Week", "private invalid choice", "deliveryDayNextWeek"],
  ["line", "送餐时期 Meal Delivery Date", "2026-02-30", "freeTastingDeliveryDate"],
  ["checkout", "Note", 12, "formSubmission"],
  ["line", "其他备注 Additional Notes", false, "lineItems[1].customizations"],
])(
  "rejects invalid %s %s (%s) even after a valid answer and keeps the prior checkpoint",
  async (location, label, value, field) => {
    const source = provider({ orders: [exampleOrder(301), exampleOrder(303)] });
    const request: typeof fetch = async (input, init) => {
      const page = await (await source.request(input, init)).json();
      const first = page.result[0];
      first.formSubmission = [{ label: "Delivery Day Next Week", value: "Monday" }];
      const answers =
        location === "checkout" ? first.formSubmission : first.lineItems[1].customizations;
      answers.push({ label, value });
      return Response.json(page);
    };
    using db = await openDatabase((await kitchen()).databasePath);
    const store = new SqliteOrderIntake(db);
    store.completeSync(123);
    expect(await fetchOrders(store, { apiKey: source.apiKey, request }, "full")).toEqual({
      pages: 1,
      changed: true,
      added: 1,
      existing: 0,
      testOrders: 0,
      warnings: [],
      errors: [`response 1 result[0]: ${field}`],
    });
    expect(store.lastSync()).toBe(123);
    expect(db.prepare("SELECT order_number FROM order_lines").all()).toEqual([
      { order_number: "303" },
    ]);
    expect(
      db.prepare("SELECT json_array_length(body,'$.result') AS n FROM squarespace_responses").get(),
    ).toEqual({ n: 2 });
  },
);
