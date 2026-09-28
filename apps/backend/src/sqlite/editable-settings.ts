import {
  validateEditableSettings,
  type EditableSettings,
  type EditableSettingsPort,
} from "@lodya/core";
import type { DatabaseSync } from "node:sqlite";

type SettingsRow = Readonly<{
  planning_date_from: string;
  planning_date_to: string;
}>;

type SkuRow = Readonly<{
  category: "free_tasting" | "healthy_meal" | "one_day_tasting";
  position: number;
  sku: string;
}>;

export class SettingsNotInitializedError extends Error {
  readonly code = "SETTINGS_NOT_INITIALIZED";

  constructor() {
    super("Editable Settings have not been initialized.");
    this.name = "SettingsNotInitializedError";
  }
}

export class MalformedStoredSettingsError extends Error {
  readonly code = "MALFORMED_STORED_SETTINGS";

  constructor() {
    super("Stored Editable Settings are invalid.");
    this.name = "MalformedStoredSettingsError";
  }
}

export function mapSettingsRows(row: SettingsRow, skuRows: readonly SkuRow[]): EditableSettings {
  const values = (category: SkuRow["category"]) =>
    skuRows
      .filter((skuRow) => skuRow.category === category)
      .sort((left, right) => left.position - right.position)
      .map(({ sku }) => sku);
  const candidate: EditableSettings = {
    freeTastingSkus: values("free_tasting"),
    oneDayTastingSkus: values("one_day_tasting"),
    healthyMealSkus: values("healthy_meal"),
    planningDateFrom: row.planning_date_from,
    planningDateTo: row.planning_date_to,
  };
  const validation = validateEditableSettings(candidate);
  if (!validation.ok) throw new MalformedStoredSettingsError();
  return validation.settings;
}

export class SqliteEditableSettings implements EditableSettingsPort {
  constructor(private readonly database: DatabaseSync) {}

  load(): EditableSettings {
    const row = this.database
      .prepare("SELECT planning_date_from, planning_date_to FROM editable_settings WHERE id = 1")
      .get() as SettingsRow | undefined;
    if (row === undefined) throw new SettingsNotInitializedError();
    const skuRows = this.database
      .prepare("SELECT category, position, sku FROM setting_skus ORDER BY category, position")
      .all() as unknown as SkuRow[];
    return mapSettingsRows(row, skuRows);
  }

  replace(settings: EditableSettings): void {
    this.database.exec("BEGIN IMMEDIATE");
    try {
      const result = this.database
        .prepare(
          "UPDATE editable_settings SET planning_date_from = ?, planning_date_to = ? WHERE id = 1",
        )
        .run(settings.planningDateFrom, settings.planningDateTo);
      if (result.changes !== 1) throw new SettingsNotInitializedError();
      this.database.prepare("DELETE FROM setting_skus").run();
      const insertSku = this.database.prepare(
        "INSERT INTO setting_skus (category, position, sku) VALUES (?, ?, ?)",
      );
      for (const [category, values] of [
        ["free_tasting", settings.freeTastingSkus],
        ["one_day_tasting", settings.oneDayTastingSkus],
        ["healthy_meal", settings.healthyMealSkus],
      ] as const) {
        values.forEach((sku, position) => {
          insertSku.run(category, position, sku);
        });
      }
      this.database.exec("COMMIT");
    } catch (error) {
      this.database.exec("ROLLBACK");
      throw error;
    }
  }
}
