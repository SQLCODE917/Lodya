import { expect, it } from "vitest";
import { fetchOrders } from "../../../../apps/backend/src/orders/squarespace.js";
import { openDatabase } from "../../../../apps/backend/src/sqlite/open-database.js";
import { SqliteOrderIntake } from "../../../../apps/backend/src/sqlite/order-intake.js";
import { SqliteScheduleReads } from "../../../../apps/backend/src/sqlite/schedule-reads.js";
import { SqliteServiceSchedules } from "../../../../apps/backend/src/sqlite/service-schedules.js";
import { exampleOrder } from "../../fixtures/squarespace/variations.mjs";
import { kitchen, provider } from "./kitchen.mjs";

it("matches workbook names through stored aliases while isolating manual purchases, notes and test orders", async () => {
  using db = await openDatabase((await kitchen()).databasePath);
  db.exec(`
    INSERT INTO orders (order_number,first_source_row,customer_email,first_name,last_name,billing_address,phone,created_on,origin)
    VALUES ('12',2,'','Primary','Buyer','','','2026-12-21','workbook'),('13',3,'','Manual','Buyer','','','2026-12-21','manual');
    INSERT INTO order_lines (source_row,order_number,quantity,product_name,sku,recurring_customer_name)
    VALUES (2,'12',1,'Plan','A',NULL),(3,'13',1,'Plan','B',NULL),(4,'13',1,'Plan','C','Another Person');
  `);
  const reads = new SqliteScheduleReads(db);
  const match = (search: string) =>
    reads
      .discover({ search, page: 0, status: "all", selectedLineId: null })
      .lines.map((line) => line.lineId);
  expect(match("parent")).toEqual([]);
  const workbook = exampleOrder(203, 12);
  Object.assign(workbook.billingAddress, { firstName: "Paying", lastName: "Parent" });
  Object.assign(workbook.shippingAddress, { firstName: "Receiving", lastName: "Family" });
  workbook.formSubmission = [{ label: "姓名", value: "包子" }];
  workbook.lineItems[0].customizations = [
    { label: "Recipient Name", value: "Ada  Chan" },
    { label: "Notes", value: "Private" },
  ];
  const manual = exampleOrder(203, 13);
  manual.billingAddress.firstName = "Unrelated";
  const testOrder = exampleOrder(204, 12);
  testOrder.billingAddress.firstName = "Sandbox";
  const intake = new SqliteOrderIntake(db);
  expect(await fetchOrders(intake, provider({ orders: [workbook, manual] }), "full")).toMatchObject(
    { added: 0, existing: 2, errors: [] },
  );
  for (const name of ["parent", "receiving family", "包子", "ada chan", "primary buyer"])
    expect(match(name)).toEqual([2]);
  expect(match("private")).toEqual([]);
  expect(match("unrelated")).toEqual([]);
  expect(match("another person")).toEqual([3, 4]);
  expect(match("manual buyer")).toEqual([3, 4]);
  expect(await fetchOrders(intake, provider({ orders: [testOrder] }), "full")).toMatchObject({
    testOrders: 1,
    errors: [],
  });
  expect(match("sandbox")).toEqual([]);
  db.exec("UPDATE squarespace_responses SET body='broken' WHERE id=2");
  const reopened = new SqliteScheduleReads(db);
  expect(reopened.exact([2])[0]?.otherNames).toContain("Ada Chan");

  const store = new SqliteServiceSchedules(db);
  const schedule = {
    lineId: 2,
    customerId: "order-line:2",
    days: [
      { date: "2027-01-08", mealPlanDay: 1, skipped: false },
      { date: "2027-01-09", mealPlanDay: null, skipped: true },
    ],
    revision: 1,
    closed: false,
  };
  expect(store.save(schedule, null, "Ada Chan")).toBe(true);
  expect(store.save({ ...schedule, customerId: "orphan" }, null, "Another Person")).toBe(false);
  expect(db.prepare("SELECT display_name FROM customers").all()).toEqual([
    { display_name: "Ada Chan" },
  ]);
});

it("withdraws aliases as soon as two provider identities claim an unlinked Workbook number", async () => {
  using db = await openDatabase((await kitchen()).databasePath);
  db.exec(`INSERT INTO orders(order_number,first_source_row,customer_email,first_name,last_name,billing_address,phone,created_on)
 VALUES('12',2,'','Recorded','Buyer','','','2026-02-01');
 INSERT INTO order_lines(source_row,order_number,quantity,product_name,sku) VALUES(2,'12',1,'Plan','A')`);
  const store = new SqliteOrderIntake(db);
  const reads = new SqliteScheduleReads(db);
  const raw = exampleOrder(203, 12);
  raw.formSubmission = [{ label: "名字", value: "Name One" }];
  await fetchOrders(store, provider({ orders: [raw] }), "full");
  expect(reads.exact([2])[0]?.otherNames).toContain("Name One");
  raw.id = "other-12";
  raw.formSubmission = [{ label: "名字", value: "Name Two" }];
  expect(await fetchOrders(store, provider({ orders: [raw] }), "full")).toMatchObject({
    added: 0,
    changed: true,
  });
  expect(reads.exact([2])[0]?.otherNames).toBeUndefined();
  expect(await fetchOrders(store, provider({ orders: [raw] }), "full")).toMatchObject({
    changed: false,
  });
  expect(reads.exact([2])[0]?.orderName).toBe("Recorded Buyer");
});
