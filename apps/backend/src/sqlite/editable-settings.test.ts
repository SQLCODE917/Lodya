import { type EditableSettings, updateEditableSettings } from "@lodya/core";
import { DatabaseSync } from "node:sqlite";
import { afterEach, describe, expect, it } from "vitest";

import { SqliteEditableSettings, SettingsNotInitializedError } from "./editable-settings.js";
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
  return { database, settings: new SqliteEditableSettings(database) };
}

afterEach(() => {
  for (const database of databases.splice(0)) database.close();
});

describe("SqliteEditableSettings", () => {
  it("maps ordered rows and replaces all settings transactionally", async () => {
    const { settings } = openSettings();
    expect(settings.load()).toEqual(SETTINGS);
    const changed = {
      ...SETTINGS,
      freeTastingSkus: ["FREE-NEW", "FREE-SECOND"],
      planningDateTo: "2026-01-08",
    };
    await expect(updateEditableSettings(changed, settings)).resolves.toEqual({
      outcome: "updated",
      settings: changed,
    });
    expect(settings.load()).toEqual(changed);
  });

  it("returns an empty read and rejects a replacement when settings are absent", () => {
    const { settings } = openSettings(false);
    expect(settings.load()).toBeNull();
    expect(() => settings.replace(SETTINGS)).toThrowError(SettingsNotInitializedError);
  });

  it("rolls back the date and SKU replacement after a write failure", () => {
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
    expect(settings.load()).toEqual(SETTINGS);
  });

  it("rejects malformed deterministic stored settings", () => {
    const { database, settings } = openSettings();
    database.prepare("UPDATE editable_settings SET planning_date_from = 'bad'").run();
    expect(() => settings.load()).toThrow("Stored Editable Settings are invalid.");
  });
});
