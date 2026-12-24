import { appendOrder, type AcceptedOrder } from "@lodya/core";
import { expect, it } from "vitest";
import { manualOrder } from "../../../../apps/backend/src/orders/manual.js";
import { fetchOrders } from "../../../../apps/backend/src/orders/squarespace.js";
import { openDatabase } from "../../../../apps/backend/src/sqlite/open-database.js";
import { SqliteOrderIntake } from "../../../../apps/backend/src/sqlite/order-intake.js";
import { SqliteOrderLedger } from "../../../../apps/backend/src/sqlite/order-ledger.js";
import { SqliteScheduleReads } from "../../../../apps/backend/src/sqlite/schedule-reads.js";
import { SqliteServiceSchedules } from "../../../../apps/backend/src/sqlite/service-schedules.js";
import { exampleOrder } from "../../fixtures/squarespace/variations.mjs";
import { kitchen, provider } from "./kitchen.mjs";

// Inspect the full input before SQLite projects the current ledger columns.
class Intake extends SqliteOrderIntake {
  readonly purchases: AcceptedOrder[] = [];
  override append(order: AcceptedOrder) {
    this.purchases.push(order);
    return super.append(order);
  }
}

it("keeps checkout, shipping and both recipients separate from the same manual receipt number", async () => {
  using db = await openDatabase((await kitchen()).databasePath);
  const intake = new Intake(db);
  const source = provider({ orders: [exampleOrder(403)] });
  expect(await fetchOrders(intake, source, "full")).toMatchObject({
    added: 1,
    errors: [],
    warnings: [],
  });
  expect(intake.purchases[0]).toMatchObject({
    orderNumber: "403",
    origin: {
      kind: "squarespace",
      externalId: "order-403",
      responseId: 1,
      customerId: "buyer-5",
      paymentState: "PAID",
      fulfillmentStatus: "PENDING",
    },
    purchaser: {
      firstName: "Indigo",
      lastName: "Moss",
      address: "5 Sample Lane, Sampleton, NY 10001",
      email: "buyer5@example.test",
      phone: "+1 212 555 0105",
    },
    shipping: {
      firstName: "Glen",
      lastName: "Bay",
      address: "9 Example Court, Sampleton, NY 10001",
      phone: "+1 212 555 0109",
    },
    summary: { firstName: "Nova", lastName: "Fern", phone: "" },
    lines: [
      {
        provider: { lineId: "line-403-a", productId: "p-daily", variantId: "v-daily" },
        destination: { source: "line", address: "11 Example Court" },
        healthyMealsNote: "Ring bell Call before delivery",
        recipient: {
          name: "Nova Fern",
          address: "11 Example Court",
          email: "nova@example.test",
          phone: null,
        },
      },
      {
        provider: { lineId: "line-403-b", productId: "p-review", variantId: "v-review" },
        destination: { source: "line", address: "12 Example Court" },
        healthyMealsNote: "Leave at desk Call before delivery",
        recipient: {
          name: "Vale Birch",
          address: "12 Example Court",
          email: "vale@example.test",
          phone: "+1 212 555 0112",
        },
      },
    ],
  });
  const receipt = manualOrder({
    orderNumber: "403",
    createdOn: "2026-04-02T12:00:00Z",
    firstName: "Manual",
    lastName: "Buyer",
    phone: "555-0100",
    customerEmail: "counter@example.test",
    billingAddress: "1 Lane",
    shippingAddress: "2 Lane",
    lines: ["One", "Two"].map((name) => ({
      sku: "PLAN-DAILY",
      quantity: 1,
      productName: "Lunch",
      healthyMealsNote: " Keep as written ",
      healthyMealsDeliveryDate: "2026-04-08",
      deliveryDayNextWeek: "Wednesday",
      recurringCustomerName: name,
      recurringDeliveryAddress: `${name} Court`,
    })),
  });
  expect(appendOrder(receipt, intake)).toEqual({ outcome: "added" });
  expect(intake.purchases[1]).toMatchObject({
    orderNumber: "manual:403",
    origin: { kind: "manual" },
    purchaser: {
      firstName: "Manual",
      lastName: "Buyer",
      phone: "555-0100",
      email: "counter@example.test",
      address: "1 Lane",
    },
    shipping: { firstName: null, lastName: null, phone: null, address: "2 Lane" },
    summary: { firstName: "Manual", lastName: "Buyer", phone: "555-0100" },
    lines: ["One", "Two"].map((name) => ({
      provider: null,
      recipient: { name, address: `${name} Court`, phone: null, email: null },
    })),
  });
  const ledger = new SqliteOrderLedger(db);
  const saved = ledger.page().orders;
  expect(saved[1]).toMatchObject({
    orderNumber: "manual:403",
    phone: "555-0100",
    lines: [
      {
        recurringCustomerName: "One",
        recurringDeliveryAddress: "One Court",
        healthyMealsNote: " Keep as written ",
        healthyMealsDeliveryDate: "2026-04-08",
        deliveryDayNextWeek: "Wednesday",
      },
      { recurringCustomerName: "Two", recurringDeliveryAddress: "Two Court" },
    ],
  });
  expect(appendOrder(receipt, intake)).toEqual({ outcome: "existing" });
  expect(await fetchOrders(intake, source, "full")).toMatchObject({
    existing: 1,
    added: 0,
    errors: [],
  });
  expect(ledger.page().orders).toEqual(saved);
  expect(db.prepare("SELECT count(*) AS n FROM squarespace_responses").get()).toEqual({ n: 1 });
});

it("reads both email labels and keeps distinct conflicting answers private on first import and replay", async () => {
  const gift = exampleOrder(403);
  gift.lineItems[0].customizations.push(
    { label: "电子邮箱 Email", value: "  nova@example.test " },
    { label: "姓名 Name", value: "  " },
    { label: "电话 Phone", value: " " },
  );
  gift.lineItems[1].customizations.push(
    { label: "电子邮箱 Email", value: "other@example.test" },
    { label: "电子邮件 Email", value: "third@example.test" },
    { label: "地址 Address", value: "Another address" },
  );
  const source = provider({ orders: [exampleOrder(301), gift] });
  using db = await openDatabase((await kitchen()).databasePath);
  const intake = new Intake(db);
  expect(await fetchOrders(intake, source, "full")).toEqual({
    pages: 1,
    changed: true,
    added: 2,
    existing: 0,
    testOrders: 0,
    errors: [],
    warnings: [
      "response 1 result[1]: lineItems[1].recipient.address: conflicting answers",
      "response 1 result[1]: lineItems[1].recipient.email: conflicting answers",
    ],
  });
  expect(intake.purchases[0]?.lines[1]?.recipient?.email).toBe("rae@example.test");
  expect(intake.purchases[1]?.lines[1]?.destination).toEqual({
    source: "review",
    address: null,
    answers: ["12 Example Court", "Another address"],
  });
  expect(intake.purchases[1]?.lines.map((line) => line.recipient)).toEqual([
    { name: "Nova Fern", email: "nova@example.test", phone: null, address: "11 Example Court" },
    { name: "Vale Birch", email: null, phone: "+1 212 555 0112", address: null },
  ]);
  expect(
    JSON.parse(String(db.prepare("SELECT body FROM squarespace_responses").get()?.body)).result[1],
  ).toEqual(gift);
  expect(await fetchOrders(intake, source, "full")).toMatchObject({
    existing: 2,
    warnings: [],
    errors: [],
  });
});

it("skips a disputed name and leaves the next recipient's disputed phone blank", async () => {
  const gift = exampleOrder(403);
  gift.lineItems[0].customizations.push(
    { label: "姓名 Name", value: "Other Guest" },
    { label: "电话 Phone", value: "555-0100" },
  );
  gift.lineItems[1].customizations.push({ label: "电话 Phone", value: "555-0101" });
  using db = await openDatabase((await kitchen()).databasePath);
  const intake = new Intake(db);
  expect(await fetchOrders(intake, provider({ orders: [gift] }), "full")).toMatchObject({
    added: 1,
    errors: [],
    warnings: [
      "response 1 result[0]: lineItems[0].recipient.name: conflicting answers",
      "response 1 result[0]: lineItems[1].recipient.phone: conflicting answers",
    ],
  });
  expect(intake.purchases[0]).toMatchObject({
    summary: { firstName: "Vale", lastName: "Birch", phone: "" },
    lines: [
      { recipient: { name: null, phone: "555-0100" } },
      { recipient: { name: "Vale Birch", phone: null } },
    ],
  });
});

it("preserves historical provider identities and purchase states even for a retired or reused SKU", async () => {
  using db = await openDatabase((await kitchen()).databasePath);
  const intake = new Intake(db);
  expect(
    await fetchOrders(intake, provider({ orderPages: ["history.json"] }), "full"),
  ).toMatchObject({ added: 3, errors: [] });
  expect(intake.purchases.slice(1)).toMatchObject([
    {
      orderNumber: "502",
      origin: { paymentState: "REFUNDED", fulfillmentStatus: "FULFILLED" },
      lines: [
        { provider: { lineId: "line-502-a", productId: "p-retired", variantId: "v-retired" } },
      ],
    },
    {
      orderNumber: "503",
      origin: { paymentState: "REFUNDED", fulfillmentStatus: "CANCELED" },
      lines: [{ provider: { lineId: "line-503-a", productId: "p-former", variantId: "v-former" } }],
    },
  ]);
});

it("preserves namesakes, local line IDs and the confirmed Customer after reordering repeated products and reopening SQLite", async () => {
  const { databasePath } = await kitchen();
  const order = exampleOrder(201);
  for (const [i, line] of order.lineItems.entries())
    line.customizations.push({ label: "姓名 Name", value: i ? "Second Guest" : "First Guest" });
  const schedule = {
    lineId: 2,
    customerId: "order-line:2",
    days: [
      { date: "2026-04-06", mealPlanDay: 1, skipped: false },
      { date: "2026-04-07", mealPlanDay: null, skipped: true },
    ],
    revision: 1,
    closed: false,
  };
  const others = [exampleOrder(202), exampleOrder(203)];
  {
    using db = await openDatabase(databasePath);
    const intake = new Intake(db);
    expect(
      await fetchOrders(intake, provider({ orders: [order, ...others] }), "full"),
    ).toMatchObject({ added: 3, errors: [] });
    expect(
      intake.purchases.map((o) => o.origin.kind === "squarespace" && o.origin.customerId),
    ).toEqual(["buyer-2", "buyer-3", "buyer-2"]);
    expect(new SqliteServiceSchedules(db).save(schedule, null, "First Guest")).toBe(true);
  }
  order.lineItems.reverse();
  using db = await openDatabase(databasePath);
  const intake = new Intake(db);
  expect(await fetchOrders(intake, provider({ orders: [order, ...others] }), "full")).toMatchObject(
    { added: 0, existing: 3, errors: [] },
  );
  expect(intake.purchases[0]?.lines.map((l) => [l.provider?.lineId, l.recipient?.name])).toEqual([
    ["line-201-b", "Second Guest"],
    ["line-201-a", "First Guest"],
  ]);
  expect(new SqliteOrderLedger(db).page().orders[0]).toMatchObject({
    firstName: "First",
    lines: [
      { sourceRow: 2, recurringCustomerName: "First Guest" },
      { sourceRow: 3, recurringCustomerName: "Second Guest" },
    ],
  });
  const reads = new SqliteScheduleReads(db);
  expect(reads.exact([2, 3]).map((l) => l.schedule)).toEqual([schedule, null]);
  expect(
    reads
      .discover({ search: "ari brook", page: 0, status: "all", selectedLineId: null })
      .lines.map((l) => l.orderNumber),
  ).toEqual(["201", "201", "202", "202", "203"]);
});

it.each([
  ["missing", "lineItems[0].id"],
  ["blank", "lineItems[0].id"],
  ["duplicate", "lineItems[1].id: duplicate"],
  ["phone", "lineItems[0].customizations"],
])(
  "archives a purchase with a %s fault, rejects all its lines and accepts the next purchase",
  async (fault, field) => {
    using db = await openDatabase((await kitchen()).databasePath);
    const source = provider({ orders: [exampleOrder(403), exampleOrder(404)] });
    const request: typeof fetch = async (input, init) => {
      const page = await (await source.request(input, init)).json();
      const [first, second] = page.result[0].lineItems;
      if (fault === "missing") delete first.id;
      if (fault === "blank") first.id = " ";
      if (fault === "duplicate") second.id = first.id;
      if (fault === "phone") first.customizations.push({ label: "电话 Phone", value: 123 });
      return Response.json(page);
    };
    const intake = new Intake(db);
    expect(await fetchOrders(intake, { apiKey: source.apiKey, request }, "full")).toEqual({
      pages: 1,
      changed: true,
      added: 1,
      existing: 0,
      testOrders: 0,
      warnings: [],
      errors: [`response 1 result[0]: ${field}`],
    });
    expect(intake.lastSync()).toBeNull();
    expect(intake.purchases.map((o) => o.orderNumber)).toEqual(["404"]);
    expect(db.prepare("SELECT order_number FROM order_lines").all()).toEqual([
      { order_number: "404" },
    ]);
    expect(
      db.prepare("SELECT json_array_length(body,'$.result') AS n FROM squarespace_responses").get(),
    ).toEqual({ n: 2 });
  },
);
