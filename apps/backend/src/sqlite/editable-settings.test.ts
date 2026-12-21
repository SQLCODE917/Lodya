import { type EditableSettings, updateEditableSettings } from "@lodya/core";
import { DatabaseSync } from "node:sqlite";
import { afterEach, describe, expect, it } from "vitest";

import { SqliteEditableSettings } from "./editable-settings.js";
import { runMigrations } from "./migrations.js";

const SETTINGS: EditableSettings = {
  freeTastingSkus: ["FREE"],
  oneDayTastingSkus: ["ONE"],
  healthyMealSkus: ["HEALTHY-A", "HEALTHY-B"],
  planningDateFrom: "2026-01-01",
  planningDateTo: "2026-01-07",
};

const databases: DatabaseSync[] = [];

function openSettings(initialized = true) {
  const database = new DatabaseSync(":memory:");
  database.exec("PRAGMA foreign_keys = ON");
  runMigrations(database);
  if (initialized) {
    database
      .prepare("INSERT INTO editable_settings VALUES (1, ?, ?)")
      .run(SETTINGS.planningDateFrom, SETTINGS.planningDateTo);
    const insert = database.prepare("INSERT INTO setting_skus VALUES (?, ?, ?)");
    insert.run("free_tasting", 0, "FREE");
    insert.run("one_day_tasting", 0, "ONE");
    insert.run("healthy_meal", 1, "HEALTHY-B");
    insert.run("healthy_meal", 0, "HEALTHY-A");
  }
  databases.push(database);
  return {
    database,
    settings: new SqliteEditableSettings(
      database,
      () => ({ from: "2026-12-21", through: "2026-12-28" }),
      { freeTastingSku: "FREE-CONFIG", oneDayTastingSku: "ONE-CONFIG" },
    ),
  };
}

afterEach(() => {
  for (const database of databases.splice(0)) database.close();
});

describe("SqliteEditableSettings", () => {
  const active = {
    ...SETTINGS,
    freeTastingSkus: ["FREE-CONFIG"],
    oneDayTastingSkus: ["ONE-CONFIG"],
    planningDateFrom: "2026-12-21",
    planningDateTo: "2026-12-28",
  };
  it("loads current dates and configuration while preserving workbook data on healthy SKU edits", async () => {
    const { database, settings } = openSettings();
    expect(settings.load()).toEqual(active);
    const changed = { ...active, healthyMealSkus: ["NEW"] };
    await expect(updateEditableSettings({ healthyMealSkus: ["NEW"] }, settings)).resolves.toEqual({
      outcome: "updated",
      settings: changed,
    });
    expect(settings.load()).toEqual(changed);
    expect(database.prepare("SELECT planning_date_from FROM editable_settings").get()).toEqual({
      planning_date_from: SETTINGS.planningDateFrom,
    });
    expect(
      database.prepare("SELECT sku FROM setting_skus WHERE category='free_tasting'").get(),
    ).toEqual({ sku: "FREE" });
  });
  it("works without seeding a workbook", () => {
    const { settings } = openSettings(false);
    expect(settings.load()).toEqual({ ...active, healthyMealSkus: [] });
    settings.replace(SETTINGS);
    expect(settings.load()).toEqual(active);
  });
  it("rolls back the healthy SKU replacement after a write failure", () => {
    const { database, settings } = openSettings();
    database.exec(`
      CREATE TRIGGER reject_setting_sku
      BEFORE INSERT ON setting_skus
      WHEN NEW.sku = 'REJECT'
      BEGIN
        SELECT RAISE(ABORT, 'injected settings failure');
      END;
    `);
    expect(() => settings.replace({ ...SETTINGS, healthyMealSkus: ["REJECT"] })).toThrow(
      /injected settings failure/,
    );
    expect(settings.load()).toEqual(active);
  });

  it("rejects malformed deterministic stored settings", () => {
    const { database, settings } = openSettings();
    database
      .prepare("UPDATE setting_skus SET sku=' ' WHERE category='healthy_meal' AND position=0")
      .run();
    expect(() => settings.load()).toThrow("Stored Editable Settings are invalid.");
  });
});
