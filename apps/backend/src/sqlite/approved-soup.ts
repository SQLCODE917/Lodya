import type { ApprovedSoupPort, StoredSoupPlacement } from "@lodya/core";
import type { DatabaseSync } from "node:sqlite";

export class SqliteApprovedSoup implements ApprovedSoupPort {
  constructor(private readonly database: DatabaseSync) {}

  async transaction<T>(command: () => Promise<T>): Promise<T> {
    this.database.exec("BEGIN IMMEDIATE");
    try {
      const result = await command();
      this.database.exec("COMMIT");
      return result;
    } catch (error) {
      this.database.exec("ROLLBACK");
      throw error;
    }
  }

  list(date: string): readonly StoredSoupPlacement[] {
    return this.database
      .prepare(`
      SELECT service_date AS date, p.customer_id AS customerId, c.display_name AS recipient,
        slot, recipe_key AS recipeKey, recipe_name AS recipeName, portions, unit,
        order_line_id AS orderLineId, schedule_revision AS scheduleRevision,
        meal_plan_day AS mealPlanDay, menu_week AS week, review_basis AS reviewBasis
      FROM approved_soup_placements p JOIN customers c USING (customer_id)
      WHERE service_date = ?
      ORDER BY p.order_line_id
    `)
      .all(date) as unknown as StoredSoupPlacement[];
  }

  insert(pair: readonly [StoredSoupPlacement, StoredSoupPlacement]): void {
    if (!this.database.isTransaction) throw new Error("Soup approval requires a transaction.");
    const statement = this.database.prepare(`
      INSERT INTO approved_soup_placements (
        service_date, customer_id, slot, recipe_key, recipe_name, portions, unit,
        order_line_id, schedule_revision, meal_plan_day, menu_week, review_basis
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const placement of pair) {
      statement.run(
        placement.date,
        placement.customerId,
        placement.slot,
        placement.recipeKey,
        placement.recipeName,
        placement.portions,
        placement.unit,
        placement.orderLineId,
        placement.scheduleRevision,
        placement.mealPlanDay,
        placement.week,
        placement.reviewBasis,
      );
    }
  }
}
