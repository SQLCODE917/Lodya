import type { DatabaseSync } from "node:sqlite";
import type {
  KitchenPlanInsertResult,
  KitchenPlanReplaceResult,
  KitchenPlanRepository,
} from "@lodya/application";
import type {
  CustomerId,
  CustomerMenu,
  PlanRevision,
  PlanRevisionId,
  ServiceDate,
  StoredPlan,
} from "@lodya/domain";

import {
  mapPlanRevisionToRows,
  mapRowsToPlanRevision,
  mapRowsToStoredPlan,
  type SqlitePlanRevisionAssignmentRow,
  type SqlitePlanRevisionDishRequirementRow,
  type SqlitePlanRevisionMealRow,
  type SqlitePlanRevisionMenuRow,
  type SqlitePlanRevisionRow,
  type SqliteStoredPlanRow,
} from "./sqlite-kitchen-plan-mapping.js";

const REVISION_COLUMNS = `id, service_date AS serviceDate, revision_number AS revisionNumber,
  reason, source, planner_version AS plannerVersion, daily_dish_count AS dailyDishCount,
  optimal_daily_dish_count AS optimalDailyDishCount`;

export class SqliteKitchenPlanRepository implements KitchenPlanRepository {
  constructor(private readonly database: DatabaseSync) {}

  async findCurrent(serviceDate: ServiceDate): Promise<StoredPlan | null> {
    const stored = this.database
      .prepare(
        "SELECT service_date AS serviceDate, current_revision_id AS currentRevisionId FROM stored_plans WHERE service_date = ?",
      )
      .get(serviceDate) as SqliteStoredPlanRow | undefined;
    if (stored === undefined) return null;
    const revision = this.loadRevision(String(stored.currentRevisionId));
    return mapRowsToStoredPlan(stored, revision);
  }

  async listRevisions(serviceDate: ServiceDate): Promise<readonly PlanRevision[]> {
    const rows = this.database
      .prepare(
        `SELECT ${REVISION_COLUMNS} FROM plan_revisions WHERE service_date = ? ORDER BY revision_number`,
      )
      .all(serviceDate) as SqlitePlanRevisionRow[];
    return rows.map((row) => this.mapRevision(row));
  }

  async insertInitial(planRevision: PlanRevision): Promise<KitchenPlanInsertResult> {
    this.database.exec("BEGIN IMMEDIATE");
    try {
      const existing = this.database
        .prepare("SELECT 1 FROM stored_plans WHERE service_date = ?")
        .get(planRevision.serviceDate);
      if (existing !== undefined) {
        this.database.exec("ROLLBACK");
        return { kind: "date_conflict" };
      }
      this.insertRevision(planRevision);
      this.database
        .prepare("INSERT INTO stored_plans (service_date, current_revision_id) VALUES (?, ?)")
        .run(planRevision.serviceDate, planRevision.id);
      this.database.exec("COMMIT");
      return { kind: "inserted" };
    } catch (error) {
      this.database.exec("ROLLBACK");
      if (isDateConflict(error)) return { kind: "date_conflict" };
      throw error;
    }
  }

  async replaceCurrent(
    expectedRevisionId: PlanRevisionId,
    planRevision: PlanRevision,
  ): Promise<KitchenPlanReplaceResult> {
    this.database.exec("BEGIN IMMEDIATE");
    try {
      const current = this.database
        .prepare(
          "SELECT current_revision_id AS currentRevisionId FROM stored_plans WHERE service_date = ?",
        )
        .get(planRevision.serviceDate) as Readonly<{ currentRevisionId: unknown }> | undefined;
      if (current === undefined) {
        this.database.exec("ROLLBACK");
        return { kind: "not_found" };
      }
      if (current.currentRevisionId !== expectedRevisionId) {
        this.database.exec("ROLLBACK");
        return { kind: "revision_conflict" };
      }
      this.insertRevision(planRevision);
      const update = this.database
        .prepare(
          "UPDATE stored_plans SET current_revision_id = ? WHERE service_date = ? AND current_revision_id = ?",
        )
        .run(planRevision.id, planRevision.serviceDate, expectedRevisionId);
      if (Number(update.changes) !== 1) {
        this.database.exec("ROLLBACK");
        return { kind: "revision_conflict" };
      }
      this.database.exec("COMMIT");
      return { kind: "replaced" };
    } catch (error) {
      this.database.exec("ROLLBACK");
      throw error;
    }
  }

  async findCustomerMenu(
    customerId: CustomerId,
    serviceDate: ServiceDate,
  ): Promise<CustomerMenu | null> {
    const current = await this.findCurrent(serviceDate);
    return (
      current?.currentRevision.kitchenDayPlan.customerMenus.find(
        (menu) => menu.customerId === customerId,
      ) ?? null
    );
  }

  private insertRevision(planRevision: PlanRevision): void {
    const rows = mapPlanRevisionToRows(planRevision);
    const revision = rows.revision;
    this.database
      .prepare(
        `INSERT INTO plan_revisions (
          id, service_date, revision_number, reason, source, planner_version,
          daily_dish_count, optimal_daily_dish_count
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        revision.id,
        revision.serviceDate,
        revision.revisionNumber,
        revision.reason,
        revision.source,
        revision.plannerVersion,
        revision.dailyDishCount,
        revision.optimalDailyDishCount,
      );
    const insertMenu = this.database.prepare(
      "INSERT INTO plan_revision_menus (revision_id, position, subscription_id, customer_id) VALUES (?, ?, ?, ?)",
    );
    for (const row of rows.menus) {
      insertMenu.run(row.revisionId, row.position, row.subscriptionId, row.customerId);
    }
    const insertMeal = this.database.prepare(
      "INSERT INTO plan_revision_meals (revision_id, menu_position, position, meal_type) VALUES (?, ?, ?, ?)",
    );
    for (const row of rows.meals) {
      insertMeal.run(row.revisionId, row.menuPosition, row.position, row.mealType);
    }
    const insertAssignment = this.database.prepare(
      "INSERT INTO plan_revision_assignments (revision_id, menu_position, meal_position, position, recipe_id) VALUES (?, ?, ?, ?, ?)",
    );
    for (const row of rows.assignments) {
      insertAssignment.run(
        row.revisionId,
        row.menuPosition,
        row.mealPosition,
        row.position,
        row.recipeId,
      );
    }
    const insertDish = this.database.prepare(
      "INSERT INTO plan_revision_dish_requirements (revision_id, position, recipe_id, quantity) VALUES (?, ?, ?, ?)",
    );
    for (const row of rows.dishRequirements) {
      insertDish.run(row.revisionId, row.position, row.recipeId, row.quantity);
    }
  }

  private loadRevision(id: string): PlanRevision {
    const row = this.database
      .prepare(`SELECT ${REVISION_COLUMNS} FROM plan_revisions WHERE id = ?`)
      .get(id) as SqlitePlanRevisionRow | undefined;
    if (row === undefined) throw new Error(`Stored Plan Revision "${id}" was not found.`);
    return this.mapRevision(row);
  }

  private mapRevision(row: SqlitePlanRevisionRow): PlanRevision {
    const id = String(row.id);
    const menus = this.database
      .prepare(
        "SELECT revision_id AS revisionId, position, subscription_id AS subscriptionId, customer_id AS customerId FROM plan_revision_menus WHERE revision_id = ? ORDER BY position",
      )
      .all(id) as SqlitePlanRevisionMenuRow[];
    const meals = this.database
      .prepare(
        "SELECT revision_id AS revisionId, menu_position AS menuPosition, position, meal_type AS mealType FROM plan_revision_meals WHERE revision_id = ? ORDER BY menu_position, position",
      )
      .all(id) as SqlitePlanRevisionMealRow[];
    const assignments = this.database
      .prepare(
        "SELECT revision_id AS revisionId, menu_position AS menuPosition, meal_position AS mealPosition, position, recipe_id AS recipeId FROM plan_revision_assignments WHERE revision_id = ? ORDER BY menu_position, meal_position, position",
      )
      .all(id) as SqlitePlanRevisionAssignmentRow[];
    const dishes = this.database
      .prepare(
        "SELECT revision_id AS revisionId, position, recipe_id AS recipeId, quantity FROM plan_revision_dish_requirements WHERE revision_id = ? ORDER BY position",
      )
      .all(id) as SqlitePlanRevisionDishRequirementRow[];
    return mapRowsToPlanRevision(row, menus, meals, assignments, dishes);
  }
}

function isDateConflict(error: unknown): boolean {
  return (
    error instanceof Error &&
    error.message === "UNIQUE constraint failed: stored_plans.service_date"
  );
}
