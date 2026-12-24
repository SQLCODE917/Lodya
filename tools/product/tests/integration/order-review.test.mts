import { DatabaseSync } from "node:sqlite";
import { expect, it } from "vitest";
import { deriveHealthyMeals, deriveFreeTastings, appendOrder } from "@lodya/core";
import { manualOrder } from "../../../../apps/backend/src/orders/manual.js";
import { fetchOrders } from "../../../../apps/backend/src/orders/squarespace.js";
import { openDatabase } from "../../../../apps/backend/src/sqlite/open-database.js";
import { SqliteOrderIntake } from "../../../../apps/backend/src/sqlite/order-intake.js";
import { SqliteOrderLedger } from "../../../../apps/backend/src/sqlite/order-ledger.js";
import { SqliteScheduleReads } from "../../../../apps/backend/src/sqlite/schedule-reads.js";
import { SqliteServiceSchedules } from "../../../../apps/backend/src/sqlite/service-schedules.js";
import { exampleOrder } from "../../fixtures/squarespace/variations.mjs";
import { kitchen, provider } from "./kitchen.mjs";

const filters = {
  load: () => ({
    healthyMealSkus: ["PLAN-DAILY", "PLAN-REVIEW"],
    freeTastingSkus: ["TASTE-FREE"],
    oneDayTastingSkus: ["TASTE-DAY"],
    planningDateFrom: "2026-01-01",
    planningDateTo: "2026-12-31",
  }),
};
function disputed() {
  const raw = exampleOrder(403);
  for (const [label, value] of [
    ["姓名 Name", "Other"],
    ["电话 Phone", "111"],
    ["电话 Phone", "222"],
    ["电子邮件 Email", "different@example.test"],
    ["地址 Address", "Other address"],
  ] as const)
    raw.lineItems[0].customizations.push({ label, value });
  return raw;
}
it("reads all four views, confirms by exact line and keeps disputed answers off reports without access to raw pages", async () => {
  const { databasePath } = await kitchen();
  {
    using db = await openDatabase(databasePath);
    const intake = new SqliteOrderIntake(db);
    expect(
      await fetchOrders(
        intake,
        provider({
          orders: [disputed(), exampleOrder(301), exampleOrder(303)],
        }),
        "full",
      ),
    ).toMatchObject({ added: 3, errors: [] });
    await fetchOrders(intake, provider({ orderPages: ["history.json"] }), "full");
  }
  using db = await openDatabase(databasePath);
  db.exec("ALTER TABLE squarespace_responses RENAME TO inaccessible");
  const ledger = new SqliteOrderLedger(db);
  const orders = ledger.page().orders;
  const [gift, card, first, second] = ["403", "303", "502", "503"].map((number) =>
    orders.find((o) => o.orderNumber === number),
  );
  const lineId = gift?.firstSourceRow;
  if (!lineId) throw Error("Missing gift");
  const customerId = `order-line:${lineId}`;
  expect(card).toMatchObject({
    shipping: null,
    lines: [{ contact: { role: "purchaser" }, destination: { source: "missing" } }],
  });
  expect([first?.paymentState, second?.paymentState]).toEqual(["REFUNDED", "REFUNDED"]);
  expect(first?.fulfillmentStatus).not.toEqual(second?.fulfillmentStatus);
  expect(gift?.lines[0]).toMatchObject({
    contact: null,
    destination: { source: "review", address: null },
  });
  expect(gift?.lines[0]?.review.map((d) => d.field).sort()).toEqual([
    "address",
    "email",
    "name",
    "phone",
  ]);
  expect(gift?.lines[0]?.review.find((d) => d.field === "email")?.answers).toContainEqual({
    source: "line",
    label: "电子邮件 Email",
    text: "different@example.test",
  });
  const healthy = await deriveHealthyMeals(ledger, filters);
  expect(healthy).toMatchObject([
    { contactRole: null, phone: "", destination: { source: "review" } },
    { contactRole: "recipient", phone: "+1 212 555 0112" },
  ]);
  expect(JSON.stringify(healthy)).not.toContain("different@example.test");
  expect(await deriveFreeTastings(ledger, filters)).toMatchObject([{ orderNumber: "301" }]);
  const reads = new SqliteScheduleReads(db);
  expect(
    reads.discover({ search: "  GLEN   Bay ", page: 0, status: "all", selectedLineId: null }).total,
  ).toBe(2);
  expect(reads.exact([lineId])[0]?.otherNames).toContain("Nova Fern");
  expect(
    new SqliteServiceSchedules(db).save(
      {
        lineId,
        customerId,
        days: [{ date: "2026-04-06", mealPlanDay: 1, skipped: false }],
        revision: 1,
        closed: false,
      },
      null,
      "Nova Fern",
    ),
  ).toBe(true);
  expect(
    reads.candidates({ from: "2026-04-06", through: "2026-04-07" })[0]?.schedule?.customerId,
  ).toBe(customerId);
});
it("adds aliases on overlap without replacing original roles or linking a manual purchase", async () => {
  using db = await openDatabase((await kitchen()).databasePath);
  const store = new SqliteOrderIntake(db);
  const raw = exampleOrder(403);
  const ledger = new SqliteOrderLedger(db);
  const reads = new SqliteScheduleReads(db);
  const sync = () => fetchOrders(store, provider({ orders: [raw] }), "full");
  await sync();
  appendOrder(
    manualOrder({
      firstName: "Local",
      orderNumber: "403",
      createdOn: raw.createdOn,
      lines: [{ sku: "A", productName: "A", quantity: 1, recurringCustomerName: "Manual Person" }],
    }),
    store,
  );
  const original = ledger.page().orders[0];
  raw.formSubmission = [
    { label: "Recipient Name", value: "  Extra   Alias " },
    { label: "Note", value: "Not a person" },
  ];
  raw.shippingAddress.firstName = "Different";
  raw.lineItems.reverse();
  expect(await sync()).toMatchObject({ existing: 1, added: 0, changed: true });
  expect(await sync()).toMatchObject({ existing: 1, changed: false });
  raw.formSubmission.push({ label: "Note", value: "Another note" });
  expect(await sync()).toMatchObject({ existing: 1, changed: false });
  const [gift, manual] = ledger.page().orders;
  expect(gift?.names).toContain("Extra Alias");
  expect(gift?.names).not.toContain("Not a person");
  expect(gift?.lines).toEqual(original?.lines);
  expect(gift?.shipping).toEqual(original?.shipping);
  expect(manual?.names).toEqual(["Local", "Manual Person"]);
  expect(manual?.lines[0]?.contact).toMatchObject({
    name: "Manual Person",
    role: "recipient",
    phone: null,
  });
  expect(reads.exact([2, 3]).map((l) => [l.orderName, ...(l.otherNames ?? [])])).toEqual([
    gift?.names,
    gift?.names,
  ]);
});
it("rebuilds aliases and disputes for a B3 match atomically from the original version", async () => {
  const { databasePath } = await kitchen();
  {
    using db = await openDatabase(databasePath);
    const store = new SqliteOrderIntake(db);
    await fetchOrders(store, provider({ orders: [disputed()] }), "full");
    await fetchOrders(store, provider({ orders: [exampleOrder(403)] }), "full");
    db.exec(`DELETE FROM purchase_upgrade WHERE version=2;
 DELETE FROM order_aliases;
 UPDATE order_lines SET recipient_disputes=NULL;
 CREATE TRIGGER stop BEFORE UPDATE OF recipient_disputes ON order_lines BEGIN SELECT RAISE(ABORT,'stop'); END;`);
  }
  await expect(openDatabase(databasePath)).rejects.toMatchObject({ code: "ORDER_UPGRADE_FAILED" });
  {
    using db = new DatabaseSync(databasePath);
    expect(db.prepare("SELECT * FROM purchase_upgrade WHERE version=2").get()).toBeUndefined();
    expect(db.prepare("SELECT * FROM order_aliases").get()).toBeUndefined();
    db.exec("DROP TRIGGER stop");
  }
  using db = await openDatabase(databasePath);
  expect(new SqliteOrderLedger(db).page().orders[0]?.lines[0]?.review).toHaveLength(4);
  expect(db.prepare("PRAGMA foreign_key_check").all()).toEqual([]);
});

it("rejects corrupt delivery evidence and mismatched contact data without returning a private value", async () => {
  using db = await openDatabase((await kitchen()).databasePath);
  await fetchOrders(new SqliteOrderIntake(db), provider({ orders: [exampleOrder(202)] }), "full");
  const ledger = new SqliteOrderLedger(db);
  expect(ledger.page().orders[0]?.lines[0]?.review[0]).toMatchObject({ field: "weekday" });
  for (const column of ["delivery_evidence", "recipient_disputes"]) {
    db.exec("SAVEPOINT malformed");
    db.prepare(`UPDATE order_lines SET ${column}=?`).run('{"private":"private@example.test"}');
    expect(() => ledger.page().orders).toThrowError(
      expect.objectContaining({
        code: "MALFORMED_STORED_ORDER",
        message: expect.not.stringContaining("private@example.test"),
      }),
    );
    db.exec("ROLLBACK TO malformed; RELEASE malformed");
  }
  db.exec("UPDATE order_lines SET destination_source='missing'");
  expect(() => ledger.page().orders).toThrowError(
    expect.objectContaining({ code: "MALFORMED_STORED_ORDER" }),
  );
});
