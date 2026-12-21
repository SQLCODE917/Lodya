import { execFileSync } from "node:child_process";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";

export async function seedScheduleDiscovery(directory) {
  const databasePath = join(directory, "discovery.sqlite");
  const receipt = join(directory, "bootstrap.json");
  await writeFile(
    receipt,
    JSON.stringify({
      orderNumber: "DISCOVERY-SEED",
      firstName: "Synthetic",
      createdOn: "2026-12-21T12:00:00.000Z",
      lines: [{ sku: "FIRST", productName: "Synthetic soup package", quantity: 1 }],
    }),
  );
  execFileSync(process.execPath, ["apps/backend/dist/import-orders.js", "manual", receipt], {
    env: { ...process.env, LODYA_DATABASE_PATH: databasePath },
    stdio: "ignore",
  });
  using database = new DatabaseSync(databasePath);
  database.exec(`
    BEGIN;
    WITH RECURSIVE numbers(n) AS (VALUES(3) UNION ALL SELECT n+1 FROM numbers WHERE n<5303)
    INSERT INTO orders (order_number,first_source_row,customer_email,first_name,last_name,billing_address,phone,created_on)
    SELECT 'DISC-'||n,n,'','Synthetic','','','','2026-12-21T12:00:00.000Z' FROM numbers;
    INSERT INTO order_lines (source_row,order_number,quantity,product_name,sku)
    SELECT first_source_row,order_number,1,'Synthetic soup package',
      CASE WHEN first_source_row=5303 THEN 'UNKNOWN-À'
           WHEN first_source_row=5302 THEN 'LATE-SCHEDULE'
           WHEN first_source_row=3 THEN 'OTHER-SCHEDULE'
           ELSE 'BULK-5302' END
    FROM orders WHERE first_source_row>=3;
    INSERT INTO customers (customer_id,display_name,first_source_row)
    VALUES ('river','Synthetic River',2), ('lake','Synthetic Lake',3);
    INSERT INTO editable_settings (id,planning_date_from,planning_date_to)
    VALUES (1,'2027-01-08','2027-01-09');
    INSERT INTO recipes (id,source_key,chinese_name,english_name,first_source_row)
    VALUES (1,'fixture-soup','湯','Fixture Soup',2);
    INSERT INTO recipe_components (recipe_id,source_row,chinese_dish_name,english_dish_name,english_raw_ingredient)
    VALUES (1,2,'湯','Fixture Soup','Synthetic ingredient');
    INSERT INTO service_schedules (line_id,customer_id,first_service_date,delivery_allowance,skipped_dates,revision)
    VALUES (2,'river','2027-01-08',3,'[]',1),
           (3,'river','2027-01-09',3,'[]',1),
           (5302,'lake','2027-01-08',3,'[]',1);
    COMMIT;
  `);
  return databasePath;
}
