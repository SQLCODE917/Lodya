import { workbookOrder, buildOrderSeed, type OrderSourceRow } from "@lodya/core";
import { DatabaseSync } from "node:sqlite";
import { afterEach, describe, expect, it } from "vitest";

import { createWorkbookOrderWriter } from "./purchase-writer.js";
import { runMigrations } from "./migrations.js";
import { MalformedStoredOrderError, SqliteOrderLedger } from "./order-ledger.js";

const databases: DatabaseSync[] = [];
const ROW: OrderSourceRow = {
  sourceRow: 2,
  orderNumber: "1001",
  customerEmail: "customer@example.test",
  firstName: "Test",
  lastName: "Customer",
  billingAddress: "Billing",
  shippingAddress: null,
  phone: "555",
  lineItemQuantity: 1,
  lineItemProductName: "Meal",
  lineItemSku: "SKU",
  freeTastingDeliveryDate: null,
  deliveryDayNextWeek: "Monday",
  healthyMealsDeliveryDate: null,
  createdOn: "2026-01-01T12:00:00.000Z",
  recurringDeliveryAddress: null,
  recurringCustomerName: null,
  healthyMealsNote: null,
  freeTastingDueDate: null,
};

function openLedger() {
  const database = new DatabaseSync(":memory:");
  runMigrations(database);
  const order = buildOrderSeed([ROW])[0];
  if (order === undefined) throw new Error("Expected an Order fixture.");
  createWorkbookOrderWriter(database)(order);
  databases.push(database);
  return { database, ledger: new SqliteOrderLedger(database), order };
}

afterEach(() =>
  databases.splice(0).forEach((database) => {
    database.close();
  }),
);

describe("SqliteOrderLedger", () => {
  it("maps complete nested Orders in source order", () => {
    const { ledger, order } = openLedger();
    expect(ledger.page().orders).toEqual([workbookOrder(order)]);
  });

  it("pages whole orders and filters reports before mapping stored contacts", () => {
    const { database, ledger } = openLedger();
    database.exec(`
      INSERT INTO orders (order_number,first_source_row,customer_email,first_name,last_name,billing_address,phone,created_on)
      VALUES ('other',3,'','Some','One','','','2025-12-31T00:00:00Z');
      INSERT INTO order_lines (source_row,order_number,quantity,product_name,sku,recipient_disputes)
      VALUES (3,'other',1,'Meal','SKU','{}');
      UPDATE order_lines SET free_tasting_delivery_date='2026-01-02' WHERE source_row=2;
    `);
    expect(ledger.page({ page: 2, search: "test customer", selected: null })).toMatchObject({
      total: 1,
      page: 0,
      orders: [{ orderNumber: "1001" }],
    });
    const range = { from: "2026-01-01", through: "2026-01-02", skus: ["SKU"] };
    for (const date of ["purchase", "tasting"] as const) {
      expect(ledger.candidates({ ...range, date })).toMatchObject([{ orderNumber: "1001" }]);
      expect(ledger.candidates({ ...range, date, skus: ["unknown"] })).toEqual([]);
    }
    expect(() => ledger.page()).toThrow(MalformedStoredOrderError);
  });
  it("rejects malformed stored records", () => {
    const { database, ledger } = openLedger();
    database.prepare("UPDATE orders SET first_source_row = 1.5").run();
    expect(() => ledger.page().orders).toThrowError(MalformedStoredOrderError);
  });
});

it("pages whole purchases, keeps a selected line across movement and never maps unrelated pages", () => {
  const { database, ledger } = openLedger();
  database.exec(`WITH RECURSIVE numbers(n) AS (SELECT 3 UNION ALL SELECT n+1 FROM numbers WHERE n<52)
 INSERT INTO orders(order_number,first_source_row,customer_email,first_name,last_name,billing_address,phone,created_on)
 SELECT 'N'||n,n,'','Buyer',CASE WHEN n=52 THEN 'Last' ELSE 'Common' END,'','','2026-01-01' FROM numbers;
 INSERT INTO order_lines(source_row,order_number,quantity,product_name,sku)
 SELECT first_source_row,order_number,1,'Test','MEAL' FROM orders WHERE first_source_row>2;
 INSERT INTO order_lines(source_row,order_number,quantity,product_name,sku)
 VALUES(53,'N51',1,'Test','MEAL');`);
  const query = { search: "", page: 0, selected: null };
  const first = ledger.page(query);
  expect(first.orders).toHaveLength(50);
  expect(first.orders.at(-1)?.lines.map((l) => l.sourceRow)).toEqual([51, 53]);
  expect(ledger.page({ ...query, page: 99 })).toMatchObject({
    page: 1,
    total: 51,
    orders: [{ orderNumber: "N52" }],
  });
  expect(ledger.page({ ...query, selected: 52 })).toMatchObject({ page: 1, total: 51 });
  expect(ledger.page({ ...query, page: 1, selected: 53 })).toMatchObject({ page: 0, total: 51 });
  database.exec("UPDATE order_lines SET recipient_disputes='{}' WHERE source_row=2");
  expect(ledger.page({ ...query, page: 1 }).orders).toHaveLength(1);
  expect(ledger.page({ ...query, search: "buyer last" })).toMatchObject({
    page: 0,
    total: 1,
    orders: [{ orderNumber: "N52" }],
  });
  expect(ledger.page({ ...query, search: "%" })).toEqual({ page: 0, total: 0, orders: [] });
});
