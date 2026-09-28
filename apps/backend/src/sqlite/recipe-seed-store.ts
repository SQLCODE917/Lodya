import type { RecipeSeed, RecipeSeedStore, WorkbookSeed, WorkbookSeedStore } from "@lodya/core";
import type { DatabaseSync } from "node:sqlite";

export class RecipeSeedAlreadyInitializedError extends Error {
  readonly code = "RECIPE_SEED_ALREADY_INITIALIZED";

  constructor() {
    super("The Recipe catalog is already initialized.");
    this.name = "RecipeSeedAlreadyInitializedError";
  }
}

function rowCount(
  database: DatabaseSync,
  table:
    | "editable_settings"
    | "customers"
    | "menu_assignments"
    | "menu_positions"
    | "order_lines"
    | "orders"
    | "recipe_components"
    | "recipes"
    | "setting_skus",
): number {
  const result = database.prepare(`SELECT COUNT(*) AS count FROM ${table}`).get() as {
    count: number;
  };
  return result.count;
}

export class SqliteRecipeSeedStore implements RecipeSeedStore, WorkbookSeedStore {
  constructor(private readonly database: DatabaseSync) {}

  initialize(seed: RecipeSeed): void;
  initialize(seed: WorkbookSeed): void;
  initialize(seed: RecipeSeed | WorkbookSeed): void {
    this.database.exec("BEGIN IMMEDIATE");
    try {
      if (
        rowCount(this.database, "recipes") !== 0 ||
        rowCount(this.database, "recipe_components") !== 0 ||
        rowCount(this.database, "editable_settings") !== 0 ||
        rowCount(this.database, "setting_skus") !== 0 ||
        rowCount(this.database, "orders") !== 0 ||
        rowCount(this.database, "order_lines") !== 0 ||
        rowCount(this.database, "customers") !== 0 ||
        rowCount(this.database, "menu_positions") !== 0 ||
        rowCount(this.database, "menu_assignments") !== 0
      ) {
        throw new RecipeSeedAlreadyInitializedError();
      }

      const insertRecipe = this.database.prepare(`
        INSERT INTO recipes (
          source_key,
          chinese_name,
          english_name,
          first_source_row
        ) VALUES (?, ?, ?, ?)
      `);
      const insertComponent = this.database.prepare(`
        INSERT INTO recipe_components (
          recipe_id,
          source_row,
          chinese_dish_name,
          raw_ingredient,
          raw_amount,
          cooked_ingredient,
          cooked_amount,
          chinese_note,
          english_dish_name,
          english_raw_ingredient,
          english_amount,
          english_note
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);

      for (const recipe of seed.recipes) {
        const recipeResult = insertRecipe.run(
          recipe.sourceKey,
          recipe.chineseName,
          recipe.englishName,
          recipe.firstSourceRow,
        );
        const recipeId = Number(recipeResult.lastInsertRowid);
        for (const component of recipe.components) {
          insertComponent.run(
            recipeId,
            component.sourceRow,
            component.chineseDishName,
            component.rawIngredient,
            component.rawAmount,
            component.cookedIngredient,
            component.cookedAmount,
            component.chineseNote,
            component.englishDishName,
            component.englishRawIngredient,
            component.englishAmount,
            component.englishNote,
          );
        }
      }
      if ("settings" in seed) {
        this.database
          .prepare(
            "INSERT INTO editable_settings (id, planning_date_from, planning_date_to) VALUES (1, ?, ?)",
          )
          .run(seed.settings.planningDateFrom, seed.settings.planningDateTo);
        const insertSku = this.database.prepare(
          "INSERT INTO setting_skus (category, position, sku) VALUES (?, ?, ?)",
        );
        for (const [category, values] of [
          ["free_tasting", seed.settings.freeTastingSkus],
          ["one_day_tasting", seed.settings.oneDayTastingSkus],
          ["healthy_meal", seed.settings.healthyMealSkus],
        ] as const) {
          values.forEach((sku, position) => {
            insertSku.run(category, position, sku);
          });
        }
        const insertOrder = this.database.prepare(`
          INSERT INTO orders (
            order_number, first_source_row, customer_email, first_name, last_name,
            billing_address, shipping_address, phone, created_on
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);
        const insertOrderLine = this.database.prepare(`
          INSERT INTO order_lines (
            source_row, order_number, quantity, product_name, sku,
            free_tasting_delivery_date, delivery_day_next_week,
            healthy_meals_delivery_date, recurring_delivery_address,
            recurring_customer_name, healthy_meals_note, free_tasting_due_date
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);
        for (const order of seed.orders) {
          insertOrder.run(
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
          for (const line of order.lines) {
            insertOrderLine.run(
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
          }
        }
        const insertCustomer = this.database.prepare(`
          INSERT INTO customers (
            customer_id, display_name, first_source_row, monday, tuesday, wednesday,
            thursday, friday, saturday, sunday, next_monday
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);
        for (const customer of seed.customers) {
          insertCustomer.run(
            customer.customerId,
            customer.displayName,
            customer.firstSourceRow,
            customer.days.monday,
            customer.days.tuesday,
            customer.days.wednesday,
            customer.days.thursday,
            customer.days.friday,
            customer.days.saturday,
            customer.days.sunday,
            customer.days.nextMonday,
          );
        }
        const insertMenuPosition = this.database.prepare(`
          INSERT INTO menu_positions (
            menu_position_id, customer_id, source_row, position, display_group
          ) VALUES (?, ?, ?, ?, ?)
        `);
        const insertMenuAssignment = this.database.prepare(`
          INSERT INTO menu_assignments (
            menu_position_id, planning_day, dish_name, recipe_id
          ) VALUES (?, ?, ?, (SELECT id FROM recipes WHERE source_key = ?))
        `);
        for (const position of seed.menuPositions) {
          insertMenuPosition.run(
            position.menuPositionId,
            position.customerId,
            position.sourceRow,
            position.position,
            position.displayGroup,
          );
          for (const assignment of Object.values(position.assignments)) {
            if (assignment === null) continue;
            insertMenuAssignment.run(
              position.menuPositionId,
              assignment.planningDay,
              assignment.dishName,
              assignment.recipeSourceKey,
            );
          }
        }
      }
      this.database.exec("COMMIT");
    } catch (error) {
      this.database.exec("ROLLBACK");
      throw error;
    }
  }
}
