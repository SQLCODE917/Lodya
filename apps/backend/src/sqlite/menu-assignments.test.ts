import {
  buildCustomerSeed,
  buildMenuPositionSeed,
  buildRecipeSeed,
  type CustomerDays,
  type MenuPositionSourceRow,
  type RecipeSeedSourceRow,
} from "@lodya/core";
import { DatabaseSync } from "node:sqlite";
import { afterEach, describe, expect, it } from "vitest";

import { MalformedStoredMenuPositionError, SqliteMenuPositions } from "./menu-assignments.js";
import { runMigrations } from "./migrations.js";
import { SqliteRecipeSeedStore } from "./recipe-seed-store.js";

const databases: DatabaseSync[] = [];
const days: CustomerDays = {
  monday: null,
  tuesday: null,
  wednesday: null,
  thursday: null,
  friday: null,
  saturday: null,
  sunday: null,
  nextMonday: null,
};
const blankDishes: MenuPositionSourceRow["dishes"] = {
  monday: null,
  tuesday: null,
  wednesday: null,
  thursday: null,
  friday: null,
  saturday: null,
  sunday: null,
  nextMonday: null,
};
const recipeRow: RecipeSeedSourceRow = {
  sourceRow: 2,
  chineseDishName: "Known",
  rawIngredient: null,
  rawAmount: null,
  cookedIngredient: null,
  cookedAmount: null,
  chineseNote: null,
  englishDishName: "Known Recipe",
  englishRawIngredient: null,
  englishAmount: null,
  englishNote: null,
};
const menuRow: MenuPositionSourceRow = {
  sourceRow: 2,
  customerDisplayName: "Customer",
  displayGroup: 1,
  dishes: { ...blankDishes, monday: "Known", friday: "Missing" },
};

function openMenu() {
  const database = new DatabaseSync(":memory:");
  database.exec("PRAGMA foreign_keys = ON");
  runMigrations(database);
  const recipeSeed = buildRecipeSeed([recipeRow]).seed;
  const customers = buildCustomerSeed([{ sourceRow: 2, displayName: "Customer", days }]);
  const menuPositions = buildMenuPositionSeed(
    [menuRow],
    customers,
    recipeSeed.recipes,
  ).menuPositions;
  new SqliteRecipeSeedStore(database).initialize({
    ...recipeSeed,
    settings: {
      freeTastingSkus: ["FREE"],
      oneDayTastingSkus: ["ONE"],
      healthyMealSkus: ["HEALTHY"],
      planningDateFrom: "2026-01-01",
      planningDateTo: "2026-01-07",
    },
    orders: [],
    customers,
    menuPositions,
  });
  databases.push(database);
  return { database, menuPositions, adapter: new SqliteMenuPositions(database) };
}

afterEach(() => {
  for (const database of databases.splice(0)) database.close();
});

describe("SqliteMenuPositions", () => {
  it("maps ordered assignments and nullable Recipe relationships", () => {
    const { adapter, menuPositions } = openMenu();
    expect(adapter.list()).toEqual(menuPositions);
    expect(adapter.find("menu-position:2")).toEqual(menuPositions[0]);
    expect(adapter.find("missing")).toBeNull();
  });

  it("replaces the Display Group and complete assignment set in one transaction", () => {
    const { adapter, menuPositions } = openMenu();
    const existing = menuPositions[0];
    if (existing === undefined) throw new Error("Expected a Menu Position fixture.");
    const updated = {
      ...existing,
      displayGroup: 4,
      assignments: {
        ...existing.assignments,
        monday: null,
        tuesday: {
          planningDay: "tuesday" as const,
          dishName: "Known",
          recipeSourceKey: "zh:Known",
        },
      },
    };
    adapter.replace(updated);
    expect(adapter.find(updated.menuPositionId)).toEqual(updated);
  });

  it("rolls back the full replacement when one assignment fails", () => {
    const { database, adapter, menuPositions } = openMenu();
    const existing = menuPositions[0];
    if (existing === undefined) throw new Error("Expected a Menu Position fixture.");
    database.exec(
      "CREATE TRIGGER reject_menu_insert BEFORE INSERT ON menu_assignments BEGIN SELECT RAISE(ABORT, 'rejected menu'); END;",
    );
    expect(() => adapter.replace({ ...existing, displayGroup: 4 })).toThrow("rejected menu");
    expect(adapter.find(existing.menuPositionId)).toEqual(existing);
  });

  it("rolls back every canonical table when a Menu Assignment seed write fails", () => {
    const database = new DatabaseSync(":memory:");
    database.exec("PRAGMA foreign_keys = ON");
    runMigrations(database);
    databases.push(database);
    database.exec(
      "CREATE TRIGGER reject_seed_menu BEFORE INSERT ON menu_assignments BEGIN SELECT RAISE(ABORT, 'rejected seed menu'); END;",
    );
    const recipeSeed = buildRecipeSeed([recipeRow]).seed;
    const customers = buildCustomerSeed([{ sourceRow: 2, displayName: "Customer", days }]);
    const menuPositions = buildMenuPositionSeed(
      [menuRow],
      customers,
      recipeSeed.recipes,
    ).menuPositions;
    expect(() =>
      new SqliteRecipeSeedStore(database).initialize({
        ...recipeSeed,
        settings: {
          freeTastingSkus: ["FREE"],
          oneDayTastingSkus: ["ONE"],
          healthyMealSkus: ["HEALTHY"],
          planningDateFrom: "2026-01-01",
          planningDateTo: "2026-01-07",
        },
        orders: [],
        customers,
        menuPositions,
      }),
    ).toThrow("rejected seed menu");
    for (const table of [
      "recipes",
      "recipe_components",
      "editable_settings",
      "setting_skus",
      "orders",
      "order_lines",
      "customers",
      "menu_positions",
      "menu_assignments",
    ]) {
      expect(database.prepare(`SELECT COUNT(*) AS count FROM ${table}`).get()).toEqual({
        count: 0,
      });
    }
  });

  it("rejects malformed stored Menu Positions", () => {
    const { database, adapter } = openMenu();
    database.prepare("UPDATE menu_positions SET position = 1.5").run();
    expect(() => adapter.list()).toThrowError(MalformedStoredMenuPositionError);
  });
});
