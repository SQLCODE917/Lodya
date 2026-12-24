import type { DatabaseSync } from "node:sqlite";

type Migration = Readonly<{
  version: number;
  name: string;
  sql: string;
}>;

export const RECIPE_SCHEMA_VERSION = 1;
export const SETTINGS_SCHEMA_VERSION = 2;
export const ORDER_SCHEMA_VERSION = 3;
export const CUSTOMER_SCHEMA_VERSION = 4;
export const MENU_SCHEMA_VERSION = 5;
export const ORDER_INTAKE_SCHEMA_VERSION = 6;
export const SERVICE_SCHEDULE_SCHEMA_VERSION = 7;
export const APPROVED_SOUP_SCHEMA_VERSION = 8;
export const ORDER_SYNC_SCHEMA_VERSION = 9;
export const CATALOG_SCHEMA_VERSION = 10;
export const PURCHASE_SCHEMA_VERSION = 11;

export const ORDER_REVIEW_SCHEMA_VERSION = 12;
export const REPORT_WINDOW_SCHEMA_VERSION = 13;
export const SCHEDULE_DAYS_SCHEMA_VERSION = 14;
export const PENDING_PURCHASE_SCHEMA_VERSION = 15;
export const SCHEDULE_CLOSURE_SCHEMA_VERSION = 16;

const MIGRATIONS: readonly Migration[] = [
  {
    version: RECIPE_SCHEMA_VERSION,
    name: "workbook_recipe_catalog",
    sql: `
      CREATE TABLE recipes (
        id INTEGER PRIMARY KEY,
        source_key TEXT NOT NULL UNIQUE,
        chinese_name TEXT,
        english_name TEXT,
        first_source_row INTEGER NOT NULL UNIQUE,
        CHECK (chinese_name IS NOT NULL OR english_name IS NOT NULL)
      );

      CREATE TABLE recipe_components (
        id INTEGER PRIMARY KEY,
        recipe_id INTEGER NOT NULL REFERENCES recipes(id) ON DELETE CASCADE,
        source_row INTEGER NOT NULL UNIQUE,
        chinese_dish_name TEXT,
        raw_ingredient TEXT,
        raw_amount TEXT,
        cooked_ingredient TEXT,
        cooked_amount TEXT,
        chinese_note TEXT,
        english_dish_name TEXT,
        english_raw_ingredient TEXT,
        english_amount TEXT,
        english_note TEXT
      );

      CREATE INDEX recipe_components_recipe_source
        ON recipe_components(recipe_id, source_row);
    `,
  },
  {
    version: SETTINGS_SCHEMA_VERSION,
    name: "editable_workbook_settings",
    sql: `
      CREATE TABLE editable_settings (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        planning_date_from TEXT NOT NULL,
        planning_date_to TEXT NOT NULL
      );

      CREATE TABLE setting_skus (
        category TEXT NOT NULL CHECK (
          category IN ('free_tasting', 'one_day_tasting', 'healthy_meal')
        ),
        position INTEGER NOT NULL CHECK (position >= 0),
        sku TEXT NOT NULL CHECK (length(sku) > 0),
        PRIMARY KEY (category, position),
        UNIQUE (category, sku)
      );
    `,
  },
  {
    version: ORDER_SCHEMA_VERSION,
    name: "workbook_order_ledger",
    sql: `
      CREATE TABLE orders (
        order_number TEXT PRIMARY KEY,
        first_source_row INTEGER NOT NULL UNIQUE,
        customer_email TEXT NOT NULL,
        first_name TEXT NOT NULL,
        last_name TEXT NOT NULL,
        billing_address TEXT NOT NULL,
        shipping_address TEXT,
        phone TEXT NOT NULL,
        created_on TEXT NOT NULL
      );

      CREATE TABLE order_lines (
        source_row INTEGER PRIMARY KEY,
        order_number TEXT NOT NULL REFERENCES orders(order_number) ON DELETE CASCADE,
        quantity INTEGER NOT NULL CHECK (quantity > 0),
        product_name TEXT NOT NULL,
        sku TEXT NOT NULL,
        free_tasting_delivery_date TEXT,
        delivery_day_next_week TEXT,
        healthy_meals_delivery_date TEXT,
        recurring_delivery_address TEXT,
        recurring_customer_name TEXT,
        healthy_meals_note TEXT,
        free_tasting_due_date TEXT
      );

      CREATE INDEX order_lines_order_source ON order_lines(order_number, source_row);
    `,
  },
  {
    version: CUSTOMER_SCHEMA_VERSION,
    name: "customer_meal_plan_days",
    sql: `
      CREATE TABLE customers (
        customer_id TEXT PRIMARY KEY,
        display_name TEXT NOT NULL,
        first_source_row INTEGER NOT NULL UNIQUE,
        monday INTEGER, tuesday INTEGER, wednesday INTEGER, thursday INTEGER,
        friday INTEGER, saturday INTEGER, sunday INTEGER, next_monday INTEGER
      );
    `,
  },
  {
    version: MENU_SCHEMA_VERSION,
    name: "menu_assignments",
    sql: `
      CREATE TABLE menu_positions (
        menu_position_id TEXT PRIMARY KEY,
        customer_id TEXT NOT NULL REFERENCES customers(customer_id),
        source_row INTEGER NOT NULL UNIQUE,
        position INTEGER NOT NULL CHECK (position > 0),
        display_group INTEGER NOT NULL CHECK (display_group > 0),
        UNIQUE (customer_id, position)
      );

      CREATE TABLE menu_assignments (
        menu_position_id TEXT NOT NULL REFERENCES menu_positions(menu_position_id) ON DELETE CASCADE,
        planning_day TEXT NOT NULL CHECK (
          planning_day IN ('monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday', 'nextMonday')
        ),
        dish_name TEXT NOT NULL CHECK (length(dish_name) > 0),
        recipe_id INTEGER REFERENCES recipes(id),
        PRIMARY KEY (menu_position_id, planning_day)
      );
    `,
  },
  {
    version: ORDER_INTAKE_SCHEMA_VERSION,
    name: "order_intake",
    sql: `
      CREATE TABLE squarespace_responses (
        id INTEGER PRIMARY KEY,
        received_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        body TEXT NOT NULL UNIQUE
      );
      ALTER TABLE orders ADD COLUMN origin TEXT NOT NULL DEFAULT 'workbook'
        CHECK (origin IN ('workbook','manual','squarespace'));
      ALTER TABLE orders ADD COLUMN squarespace_id TEXT;
      ALTER TABLE orders ADD COLUMN response_id INTEGER REFERENCES squarespace_responses(id)
        CHECK ((origin = 'squarespace' AND response_id IS NOT NULL AND squarespace_id IS NOT NULL)
            OR (origin <> 'squarespace' AND response_id IS NULL AND squarespace_id IS NULL));
      CREATE UNIQUE INDEX orders_squarespace_id ON orders(squarespace_id);
    `,
  },
  {
    version: SERVICE_SCHEDULE_SCHEMA_VERSION,
    name: "service_schedules",
    sql: `
      CREATE TABLE service_schedules (
        line_id INTEGER PRIMARY KEY REFERENCES order_lines(source_row),
        customer_id TEXT NOT NULL REFERENCES customers(customer_id),
        first_service_date TEXT NOT NULL,
        delivery_allowance INTEGER CHECK (delivery_allowance > 0),
        skipped_dates TEXT NOT NULL CHECK (json_valid(skipped_dates) AND json_type(skipped_dates) = 'array'),
        revision INTEGER NOT NULL CHECK (revision > 0)
      );
    `,
  },
  {
    version: APPROVED_SOUP_SCHEMA_VERSION,
    name: "approved_soup_placements",
    sql: `
      CREATE TABLE approved_soup_placements (
        service_date TEXT NOT NULL,
        customer_id TEXT NOT NULL REFERENCES customers(customer_id),
        slot TEXT NOT NULL CHECK (slot = 'Soup'),
        recipe_key TEXT NOT NULL REFERENCES recipes(source_key),
        recipe_name TEXT NOT NULL,
        portions INTEGER NOT NULL CHECK (portions BETWEEN 1 AND 9007199254740991),
        unit TEXT NOT NULL CHECK (unit = 'portion'),
        order_line_id INTEGER NOT NULL REFERENCES order_lines(source_row),
        schedule_revision INTEGER NOT NULL CHECK (schedule_revision > 0),
        meal_plan_day INTEGER NOT NULL CHECK (meal_plan_day > 0),
        menu_week INTEGER NOT NULL CHECK (menu_week IN (1, 2)),
        review_basis TEXT NOT NULL CHECK (json_valid(review_basis)),
        PRIMARY KEY (service_date, customer_id, slot)
      ) STRICT;
    `,
  },
  {
    version: ORDER_SYNC_SCHEMA_VERSION,
    name: "squarespace_sync",
    sql: `
      CREATE TABLE squarespace_sync (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        through_ms INTEGER NOT NULL CHECK (through_ms > 0)
      ) STRICT;
    `,
  },
  {
    version: CATALOG_SCHEMA_VERSION,
    name: "squarespace_catalog",
    sql: `
      CREATE TABLE squarespace_catalog (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        snapshot TEXT NOT NULL CHECK (json_valid(snapshot)),
        refreshed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      ) STRICT;
    `,
  },
  {
    version: PURCHASE_SCHEMA_VERSION,
    name: "purchase_evidence",
    sql: `
      -- Replace the origin restriction on response_id without rebuilding referenced orders.
      ALTER TABLE orders RENAME COLUMN response_id TO original_response;
      ALTER TABLE orders ADD COLUMN response_id INTEGER REFERENCES squarespace_responses(id);
      UPDATE orders SET response_id=original_response;
      ALTER TABLE orders DROP COLUMN original_response;
      ALTER TABLE orders ADD COLUMN result_position INTEGER CHECK (
         (result_position IS NULL OR (result_position>=0 AND response_id IS NOT NULL))
         AND ((origin IN ('squarespace','workbook') AND response_id IS NOT NULL AND squarespace_id IS NOT NULL)
           OR (origin IN ('manual','workbook') AND response_id IS NULL AND squarespace_id IS NULL))
      );
      ALTER TABLE orders ADD COLUMN checkout_customer_id TEXT;
      ALTER TABLE orders ADD COLUMN payment_state TEXT;
      ALTER TABLE orders ADD COLUMN fulfillment_status TEXT;
      ALTER TABLE orders ADD COLUMN purchaser_first_name TEXT;
      ALTER TABLE orders ADD COLUMN purchaser_last_name TEXT;
      ALTER TABLE orders ADD COLUMN purchaser_phone TEXT;
      ALTER TABLE orders ADD COLUMN shipping_first_name TEXT;
      ALTER TABLE orders ADD COLUMN shipping_last_name TEXT;
      ALTER TABLE orders ADD COLUMN shipping_phone TEXT;
      ALTER TABLE orders ADD COLUMN upgrade_issue TEXT;
      ALTER TABLE orders ADD COLUMN checked_through INTEGER;
      ALTER TABLE order_lines ADD COLUMN provider_line_id TEXT;
      ALTER TABLE order_lines ADD COLUMN provider_position INTEGER CHECK(provider_position>=0);
      ALTER TABLE order_lines ADD COLUMN product_id TEXT;
      ALTER TABLE order_lines ADD COLUMN variant_id TEXT;
      ALTER TABLE order_lines ADD COLUMN recipient_phone TEXT;
      ALTER TABLE order_lines ADD COLUMN recipient_email TEXT;
      ALTER TABLE order_lines ADD COLUMN destination_source TEXT CHECK(destination_source IN ('line','shipping','missing','review'));
      ALTER TABLE order_lines ADD COLUMN disputed_addresses TEXT CHECK(disputed_addresses IS NULL OR json_valid(disputed_addresses));
      ALTER TABLE order_lines ADD COLUMN delivery_evidence TEXT CHECK(delivery_evidence IS NULL OR json_valid(delivery_evidence));
      CREATE UNIQUE INDEX order_provider_lines ON order_lines(order_number,provider_line_id);
      CREATE UNIQUE INDEX order_provider_positions ON order_lines(order_number,provider_position);
      CREATE TABLE purchase_upgrade (
       version INTEGER PRIMARY KEY,
       time_zone TEXT NOT NULL
      ) STRICT;
    `,
  },
  {
    version: ORDER_REVIEW_SCHEMA_VERSION,
    name: "order_review",
    sql: `
      ALTER TABLE order_lines ADD COLUMN recipient_disputes TEXT
        CHECK(recipient_disputes IS NULL OR json_valid(recipient_disputes));
      CREATE TABLE order_aliases (
        order_number TEXT NOT NULL,
        provider_id TEXT NOT NULL,
        names TEXT NOT NULL CHECK(json_valid(names)),
        PRIMARY KEY(order_number,provider_id)
      ) STRICT;
      CREATE INDEX aliases_provider ON order_aliases(provider_id);
    `,
  },
  {
    version: REPORT_WINDOW_SCHEMA_VERSION,
    name: "report_windows",
    sql: `
      CREATE INDEX orders_purchase_date ON orders(substr(created_on,1,10),order_number);
      CREATE INDEX order_lines_tasting ON order_lines(sku,free_tasting_delivery_date,order_number)
        WHERE free_tasting_delivery_date IS NOT NULL;
    `,
  },
  {
    version: SCHEDULE_DAYS_SCHEMA_VERSION,
    name: "schedule_days",
    sql: `
      CREATE TABLE schedule_days (
       line_id INTEGER NOT NULL REFERENCES service_schedules(line_id),
       service_date TEXT NOT NULL CHECK(
         length(service_date)=10 AND service_date >= '0001-01-01'
         AND date(service_date,'+0 days') IS service_date AND strftime('%w',service_date)<>'0'
       ),
       meal_plan_day INTEGER CHECK(meal_plan_day BETWEEN 1 AND 40),
       skipped INTEGER NOT NULL CHECK(skipped IN (0,1) AND (skipped=0 OR meal_plan_day IS NULL)),
       PRIMARY KEY(line_id,service_date),
       UNIQUE(line_id,meal_plan_day)
      ) STRICT;
      CREATE INDEX schedule_dates ON schedule_days(service_date,line_id);

      INSERT INTO schedule_days
      SELECT line_id,value,NULL,1 FROM service_schedules,json_each(skipped_dates);

      -- Unconfirmed starts retain the date without claiming a delivery.
      INSERT INTO schedule_days SELECT line_id,first_service_date,NULL,0
      FROM service_schedules WHERE delivery_allowance IS NULL;

      -- Freeze only the finite deliveries represented by each existing schedule.
      WITH RECURSIVE calendar(line_id,day,allowance,ordinal) AS (
       SELECT line_id,first_service_date,delivery_allowance,1 FROM service_schedules
       WHERE delivery_allowance IS NOT NULL
       UNION ALL
       SELECT c.line_id,date(c.day,'+1 day'),c.allowance,
         c.ordinal + CASE WHEN strftime('%w',c.day,'+1 day')='0' OR EXISTS (
           SELECT 1 FROM schedule_days d WHERE d.line_id=c.line_id AND d.service_date=date(c.day,'+1 day')
         ) THEN 0 ELSE 1 END
       FROM calendar c
       WHERE c.ordinal < c.allowance
      )
      INSERT INTO schedule_days SELECT line_id,day,ordinal,0 FROM calendar c
      WHERE strftime('%w',day)<>'0' AND NOT EXISTS (
       SELECT 1 FROM schedule_days d WHERE d.line_id=c.line_id AND d.service_date=c.day
      );
      ALTER TABLE service_schedules DROP COLUMN first_service_date;
      ALTER TABLE service_schedules DROP COLUMN delivery_allowance;
      ALTER TABLE service_schedules DROP COLUMN skipped_dates;
      `,
  },
  {
    version: PENDING_PURCHASE_SCHEMA_VERSION,
    name: "pending_manual_purchases",
    sql: `
      -- Replace only the four receipt fields. Keep both referenced tables and their keys in place.
      DROP INDEX orders_purchase_date;
      DROP INDEX order_lines_tasting;
      ALTER TABLE orders RENAME COLUMN created_on TO old_created_on;
      ALTER TABLE orders ADD COLUMN created_on TEXT;
      UPDATE orders SET created_on=old_created_on;
      ALTER TABLE orders DROP COLUMN old_created_on;
      ALTER TABLE order_lines RENAME COLUMN sku TO old_sku;
      ALTER TABLE order_lines RENAME COLUMN product_name TO old_product_name;
      ALTER TABLE order_lines RENAME COLUMN quantity TO old_quantity;
      ALTER TABLE order_lines ADD COLUMN sku TEXT;
      ALTER TABLE order_lines ADD COLUMN product_name TEXT;
      ALTER TABLE order_lines ADD COLUMN quantity INTEGER CHECK (
        (quantity IS NOT NULL AND quantity>0 AND sku IS NOT NULL AND product_name IS NOT NULL)
        OR (quantity IS NULL AND sku IS NULL AND product_name IS NULL)
      );
      UPDATE order_lines SET sku=old_sku, product_name=old_product_name, quantity=old_quantity;
      ALTER TABLE order_lines DROP COLUMN old_sku;
      ALTER TABLE order_lines DROP COLUMN old_product_name;
      ALTER TABLE order_lines DROP COLUMN old_quantity;
      CREATE INDEX orders_purchase_date ON orders(substr(created_on,1,10),order_number);
      CREATE INDEX order_lines_tasting ON order_lines(sku,free_tasting_delivery_date,order_number)
        WHERE free_tasting_delivery_date IS NOT NULL;
      CREATE TRIGGER require_purchase_time BEFORE INSERT ON orders
        WHEN NEW.created_on IS NULL AND NEW.origin <> 'manual'
        BEGIN SELECT RAISE(ABORT,'Missing purchase time'); END;
      CREATE TRIGGER require_purchase_terms BEFORE INSERT ON order_lines
        WHEN NEW.quantity IS NULL AND NOT EXISTS (
          SELECT 1 FROM orders WHERE order_number=NEW.order_number AND origin='manual' AND created_on IS NULL
        )
        BEGIN SELECT RAISE(ABORT,'Missing purchase terms'); END;
    `,
  },
  {
    version: SCHEDULE_CLOSURE_SCHEMA_VERSION,
    name: "schedule_closure",
    sql: `ALTER TABLE service_schedules ADD COLUMN closed INTEGER NOT NULL DEFAULT 0 CHECK(closed IN (0,1));`,
  },
];

export function runMigrations(database: DatabaseSync, through = Number.POSITIVE_INFINITY): void {
  database.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY,
      name TEXT NOT NULL UNIQUE,
      applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
  `);
  const hasMigration = database.prepare("SELECT 1 FROM schema_migrations WHERE version = ?");
  const recordMigration = database.prepare(
    "INSERT INTO schema_migrations (version, name) VALUES (?, ?)",
  );

  for (const migration of MIGRATIONS) {
    if (migration.version > through) break;
    if (hasMigration.get(migration.version) !== undefined) continue;
    database.exec("BEGIN IMMEDIATE");
    try {
      database.exec(migration.sql);
      recordMigration.run(migration.version, migration.name);
      database.exec("COMMIT");
    } catch (error) {
      database.exec("ROLLBACK");
      throw error;
    }
  }
}
