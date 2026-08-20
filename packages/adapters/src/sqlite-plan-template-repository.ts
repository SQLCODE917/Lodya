import type {
  PlanTemplateInsertResult,
  PlanTemplateReplaceResult,
  PlanTemplateRepository,
} from "@lodya/application";
import type { PlanTemplate, PlanTemplateId } from "@lodya/domain";
import type { DatabaseSync } from "node:sqlite";

import {
  mapPlanTemplateToRows,
  mapRowsToPlanTemplate,
  type PlanTemplateRows,
  type SqliteFixedRecipeRow,
  type SqliteMealRequirementRow,
  type SqlitePlanTemplateRow,
  type SqliteTemplateDayRow,
} from "./sqlite-schedule-mapping.js";

export class SqlitePlanTemplateRepository implements PlanTemplateRepository {
  constructor(private readonly database: DatabaseSync) {}

  async list(): Promise<readonly PlanTemplate[]> {
    const planTemplates = this.database
      .prepare("SELECT id, name FROM plan_templates ORDER BY id")
      .all() as SqlitePlanTemplateRow[];
    const days = this.selectDays();
    const requirements = this.selectRequirements();
    const fixedRecipes = this.selectFixedRecipes();
    return planTemplates.map((row) =>
      mapRowsToPlanTemplate(
        row,
        days.filter((day) => day.planTemplateId === row.id),
        requirements.filter((requirement) => requirement.planTemplateId === row.id),
        fixedRecipes.filter((fixed) => fixed.planTemplateId === row.id),
      ),
    );
  }

  async find(id: PlanTemplateId): Promise<PlanTemplate | null> {
    const row = this.database.prepare("SELECT id, name FROM plan_templates WHERE id = ?").get(id) as
      | SqlitePlanTemplateRow
      | undefined;
    if (row === undefined) return null;
    return mapRowsToPlanTemplate(
      row,
      this.selectDays(id),
      this.selectRequirements(id),
      this.selectFixedRecipes(id),
    );
  }

  async insert(planTemplate: PlanTemplate): Promise<PlanTemplateInsertResult> {
    const rows = mapPlanTemplateToRows(planTemplate);
    this.database.exec("BEGIN IMMEDIATE");
    try {
      const inserted = this.database
        .prepare("INSERT OR IGNORE INTO plan_templates (id, name) VALUES (?, ?)")
        .run(rows.planTemplate.id, rows.planTemplate.name);
      if (Number(inserted.changes) === 0) {
        this.database.exec("COMMIT");
        return { kind: "conflict" };
      }
      this.insertChildren(rows);
      this.database.exec("COMMIT");
      return { kind: "inserted" };
    } catch (error) {
      this.database.exec("ROLLBACK");
      throw error;
    }
  }

  async replace(planTemplate: PlanTemplate): Promise<PlanTemplateReplaceResult> {
    const rows = mapPlanTemplateToRows(planTemplate);
    this.database.exec("BEGIN IMMEDIATE");
    try {
      const replaced = this.database
        .prepare("UPDATE plan_templates SET name = ? WHERE id = ?")
        .run(rows.planTemplate.name, rows.planTemplate.id);
      if (Number(replaced.changes) === 0) {
        this.database.exec("COMMIT");
        return { kind: "not_found" };
      }
      this.database
        .prepare("DELETE FROM plan_template_days WHERE plan_template_id = ?")
        .run(planTemplate.id);
      this.insertChildren(rows);
      this.database.exec("COMMIT");
      return { kind: "replaced" };
    } catch (error) {
      this.database.exec("ROLLBACK");
      throw error;
    }
  }

  private selectDays(id?: PlanTemplateId): SqliteTemplateDayRow[] {
    const sql = `SELECT plan_template_id AS planTemplateId, position
      FROM plan_template_days${id === undefined ? "" : " WHERE plan_template_id = ?"}
      ORDER BY plan_template_id, position`;
    return (
      id === undefined ? this.database.prepare(sql).all() : this.database.prepare(sql).all(id)
    ) as SqliteTemplateDayRow[];
  }

  private selectRequirements(id?: PlanTemplateId): SqliteMealRequirementRow[] {
    const sql = `SELECT plan_template_id AS planTemplateId,
        template_day_position AS templateDayPosition,
        position,
        meal_type AS mealType,
        required_recipe_count AS requiredRecipeCount
      FROM plan_template_meal_requirements${id === undefined ? "" : " WHERE plan_template_id = ?"}
      ORDER BY plan_template_id, template_day_position, position`;
    return (
      id === undefined ? this.database.prepare(sql).all() : this.database.prepare(sql).all(id)
    ) as SqliteMealRequirementRow[];
  }

  private selectFixedRecipes(id?: PlanTemplateId): SqliteFixedRecipeRow[] {
    const sql = `SELECT plan_template_id AS planTemplateId,
        template_day_position AS templateDayPosition,
        meal_requirement_position AS mealRequirementPosition,
        position,
        recipe_id AS recipeId
      FROM plan_template_fixed_recipes${id === undefined ? "" : " WHERE plan_template_id = ?"}
      ORDER BY plan_template_id, template_day_position, meal_requirement_position, position`;
    return (
      id === undefined ? this.database.prepare(sql).all() : this.database.prepare(sql).all(id)
    ) as SqliteFixedRecipeRow[];
  }

  private insertChildren(rows: PlanTemplateRows): void {
    const insertDay = this.database.prepare(
      "INSERT INTO plan_template_days (plan_template_id, position) VALUES (?, ?)",
    );
    for (const row of rows.templateDays) insertDay.run(row.planTemplateId, row.position);

    const insertRequirement = this.database.prepare(
      `INSERT INTO plan_template_meal_requirements
        (plan_template_id, template_day_position, position, meal_type, required_recipe_count)
       VALUES (?, ?, ?, ?, ?)`,
    );
    for (const row of rows.mealRequirements) {
      insertRequirement.run(
        row.planTemplateId,
        row.templateDayPosition,
        row.position,
        row.mealType,
        row.requiredRecipeCount,
      );
    }

    const insertFixedRecipe = this.database.prepare(
      `INSERT INTO plan_template_fixed_recipes
        (plan_template_id, template_day_position, meal_requirement_position, position, recipe_id)
       VALUES (?, ?, ?, ?, ?)`,
    );
    for (const row of rows.fixedRecipes) {
      insertFixedRecipe.run(
        row.planTemplateId,
        row.templateDayPosition,
        row.mealRequirementPosition,
        row.position,
        row.recipeId,
      );
    }
  }
}
