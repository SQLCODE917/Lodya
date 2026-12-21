import {
  validateEditableSettings,
  type EditableSettings,
  type EditableSettingsPort,
  type DemandRange,
} from "@lodya/core";
import type { DatabaseSync } from "node:sqlite";
import type { tastingConfiguration } from "../runtime-config.js";

export class MalformedStoredSettingsError extends Error {
  readonly code = "MALFORMED_STORED_SETTINGS";

  constructor() {
    super("Stored Editable Settings are invalid.");
    this.name = "MalformedStoredSettingsError";
  }
}

export class SqliteEditableSettings implements EditableSettingsPort {
  constructor(
    private readonly database: DatabaseSync,
    private readonly currentWeek: () => DemandRange,
    private readonly tasting: ReturnType<typeof tastingConfiguration>,
  ) {}

  load(): EditableSettings {
    const week = this.currentWeek();
    const rows = this.database
      .prepare("SELECT sku FROM setting_skus WHERE category='healthy_meal' ORDER BY position")
      .all();
    const validation = validateEditableSettings({
      freeTastingSkus: [this.tasting.freeTastingSku],
      oneDayTastingSkus: [this.tasting.oneDayTastingSku],
      healthyMealSkus: rows.map((row) => String(row.sku)),
      planningDateFrom: week.from,
      planningDateTo: week.through,
    });
    if (!validation.ok) throw new MalformedStoredSettingsError();
    return validation.settings;
  }

  replace({ healthyMealSkus }: Pick<EditableSettings, "healthyMealSkus">): void {
    this.database.exec("BEGIN IMMEDIATE");
    try {
      this.database.prepare("DELETE FROM setting_skus WHERE category='healthy_meal'").run();
      const insert = this.database.prepare(
        "INSERT INTO setting_skus (category, position, sku) VALUES ('healthy_meal', ?, ?)",
      );
      healthyMealSkus.forEach((sku, position) => {
        insert.run(position, sku);
      });
      this.database.exec("COMMIT");
    } catch (error) {
      this.database.exec("ROLLBACK");
      throw error;
    }
  }
}
