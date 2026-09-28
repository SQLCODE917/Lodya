import {
  PLANNING_DAYS,
  isMenuPosition,
  type MenuAssignment,
  type MenuPosition,
  type MenuPositionPort,
  type PlanningDay,
} from "@lodya/core";
import type { DatabaseSync } from "node:sqlite";

type PositionRow = Readonly<{
  menu_position_id: string;
  customer_id: string;
  display_name: string;
  source_row: number;
  position: number;
  display_group: number;
}>;

type AssignmentRow = Readonly<{
  menu_position_id: string;
  planning_day: string;
  dish_name: string;
  recipe_source_key: string | null;
}>;

export class MalformedStoredMenuPositionError extends Error {
  readonly code = "MALFORMED_STORED_MENU_POSITION";

  constructor(readonly menuPositionId: string) {
    super(`Stored Menu Position "${menuPositionId}" is invalid.`);
    this.name = "MalformedStoredMenuPositionError";
  }
}

function mapAssignmentRow(row: AssignmentRow): MenuAssignment {
  return {
    planningDay: row.planning_day as PlanningDay,
    dishName: row.dish_name,
    recipeSourceKey: row.recipe_source_key,
  };
}

export function mapMenuPositionRow(
  row: PositionRow,
  assignmentRows: readonly AssignmentRow[],
): MenuPosition {
  const assignments = Object.fromEntries(
    PLANNING_DAYS.map((day) => {
      const match = assignmentRows.find(
        ({ menu_position_id, planning_day }) =>
          menu_position_id === row.menu_position_id && planning_day === day,
      );
      return [day, match === undefined ? null : mapAssignmentRow(match)];
    }),
  ) as MenuPosition["assignments"];
  const menuPosition: MenuPosition = {
    menuPositionId: row.menu_position_id,
    customerId: row.customer_id,
    customerDisplayName: row.display_name,
    sourceRow: row.source_row,
    position: row.position,
    displayGroup: row.display_group,
    assignments,
  };
  if (!isMenuPosition(menuPosition)) {
    throw new MalformedStoredMenuPositionError(row.menu_position_id);
  }
  return menuPosition;
}

function load(database: DatabaseSync, menuPositionId?: string): MenuPosition[] {
  const filter = menuPositionId === undefined ? "" : " WHERE menu_position_id = ?";
  const statement = database.prepare(`
    SELECT
      menu_positions.menu_position_id,
      menu_positions.customer_id,
      customers.display_name,
      menu_positions.source_row,
      menu_positions.position,
      menu_positions.display_group
    FROM menu_positions
    JOIN customers ON customers.customer_id = menu_positions.customer_id
    ${filter}
    ORDER BY menu_positions.source_row
  `);
  const positions = (menuPositionId === undefined
    ? statement.all()
    : statement.all(menuPositionId)) as unknown as PositionRow[];
  if (positions.length === 0) return [];
  const assignmentStatement = database.prepare(`
    SELECT
      menu_assignments.menu_position_id,
      menu_assignments.planning_day,
      menu_assignments.dish_name,
      recipes.source_key AS recipe_source_key
    FROM menu_assignments
    LEFT JOIN recipes ON recipes.id = menu_assignments.recipe_id
    ${menuPositionId === undefined ? "" : "WHERE menu_assignments.menu_position_id = ?"}
  `);
  const assignments = (menuPositionId === undefined
    ? assignmentStatement.all()
    : assignmentStatement.all(menuPositionId)) as unknown as AssignmentRow[];
  return positions.map((position) => mapMenuPositionRow(position, assignments));
}

export class SqliteMenuPositions implements MenuPositionPort {
  constructor(private readonly database: DatabaseSync) {}

  list(): readonly MenuPosition[] {
    return load(this.database);
  }

  find(menuPositionId: string): MenuPosition | null {
    return load(this.database, menuPositionId)[0] ?? null;
  }

  replace(menuPosition: MenuPosition): void {
    this.database.exec("BEGIN IMMEDIATE");
    try {
      const updated = this.database
        .prepare("UPDATE menu_positions SET display_group = ? WHERE menu_position_id = ?")
        .run(menuPosition.displayGroup, menuPosition.menuPositionId);
      if (updated.changes !== 1) throw new Error("Menu Position update target disappeared.");
      this.database
        .prepare("DELETE FROM menu_assignments WHERE menu_position_id = ?")
        .run(menuPosition.menuPositionId);
      const insert = this.database.prepare(`
        INSERT INTO menu_assignments (
          menu_position_id, planning_day, dish_name, recipe_id
        ) VALUES (?, ?, ?, (SELECT id FROM recipes WHERE source_key = ?))
      `);
      for (const assignment of Object.values(menuPosition.assignments)) {
        if (assignment === null) continue;
        insert.run(
          menuPosition.menuPositionId,
          assignment.planningDay,
          assignment.dishName,
          assignment.recipeSourceKey,
        );
      }
      this.database.exec("COMMIT");
    } catch (error) {
      this.database.exec("ROLLBACK");
      throw error;
    }
  }
}
