import type { StoredSoupPlacement } from "@lodya/core";
import { expect, it } from "vitest";
import { SqliteApprovedSoup } from "./approved-soup.js";
import { openDatabase } from "./open-database.js";

it("rolls back the first placement when SQLite rejects the second", async () => {
  using db = await openDatabase(":memory:");
  db.exec(`
    INSERT INTO customers (customer_id, display_name, first_source_row)
    VALUES ('first','Synthetic River',2), ('second','Synthetic Lake',3);
    INSERT INTO orders (order_number, first_source_row, customer_email, first_name, last_name, billing_address, phone, created_on)
    VALUES ('APPROVAL',2,'','Synthetic','','','','2026-12-21T12:00:00.000Z');
    INSERT INTO order_lines (source_row,order_number,quantity,product_name,sku)
    VALUES (2,'APPROVAL',1,'Synthetic soup','FIRST'), (3,'APPROVAL',1,'Synthetic soup','SECOND');
    INSERT INTO recipes (id,source_key,english_name,first_source_row)
    VALUES (1,'shared','Synthetic soup',2);
    CREATE TRIGGER reject_second_soup BEFORE INSERT ON approved_soup_placements
    WHEN new.customer_id = 'second'
    BEGIN SELECT RAISE(ABORT, 'synthetic second placement failure'); END;
  `);
  const store = new SqliteApprovedSoup(db);
  const first: StoredSoupPlacement = {
    date: "2027-01-08",
    customerId: "first",
    recipient: "Synthetic River",
    slot: "Soup",
    recipeKey: "shared",
    recipeName: "Synthetic soup",
    portions: 2,
    unit: "portion",
    orderLineId: 2,
    scheduleRevision: 1,
    mealPlanDay: 1,
    week: 1,
    reviewBasis: '["synthetic"]',
  };
  const second: StoredSoupPlacement = {
    ...first,
    customerId: "second",
    recipient: "Synthetic Lake",
    portions: 3,
    orderLineId: 3,
    week: 2,
  };
  expect(() => store.insert([first, second])).toThrow("Soup approval requires a transaction.");
  const write = () => store.transaction(async () => store.insert([first, second]));

  await expect(write()).rejects.toThrow("synthetic second placement failure");
  expect(store.list(first.date)).toEqual([]);
  db.exec("DROP TRIGGER reject_second_soup");
  await expect(write()).resolves.toBeUndefined();
  expect(store.list(first.date)).toEqual([first, second]);
});
