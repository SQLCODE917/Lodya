import { buildOrderSeed, type OrderSourceRow } from "@lodya/core";
import { DatabaseSync } from "node:sqlite";
import { afterEach, describe, expect, it } from "vitest";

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
  database
    .prepare(
      "INSERT INTO orders (order_number, first_source_row, customer_email, first_name, last_name,billing_address,shipping_address,phone,created_on) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
    )
    .run(
      order.orderNumber,
      order.firstSourceRow,
      order.customerEmail,
      order.firstName,
      order.lastName,
      order.billingAddress,
      order.shippingAddress,
      order.phone,
      order.createdOn,
    );
  const line = order.lines[0];
  if (line === undefined) throw new Error("Expected an Order Line fixture.");
  database
    .prepare(
      "INSERT INTO order_lines(source_row,order_number,quantity,product_name,sku,free_tasting_delivery_date,delivery_day_next_week,healthy_meals_delivery_date,recurring_delivery_address,recurring_customer_name,healthy_meals_note,free_tasting_due_date) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    )
    .run(
      line.sourceRow,
      order.orderNumber,
      line.quantity,
      line.productName,
      line.sku,
      line.freeTastingDeliveryDate,
      line.deliveryDayNextWeek,
      line.healthyMealsDeliveryDate,
      line.recurringDeliveryAddress,
      line.recurringCustomerName,
      line.healthyMealsNote,
      line.freeTastingDueDate,
    );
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
    expect(ledger.list()).toEqual([order]);
  });

  it("rejects malformed stored records", () => {
    const { database, ledger } = openLedger();
    database.prepare("UPDATE orders SET first_source_row = 1.5").run();
    expect(() => ledger.list()).toThrowError(MalformedStoredOrderError);
  });
});
