import type { EditableSettings } from "@lodya/core";
export function changeSettingsCell(
  settings: EditableSettings,
  field: string,
  value: string,
): EditableSettings {
  if (field !== "healthyMealSkus") return settings;
  const values = value === "" ? [] : value.replaceAll("\r", "").split("\n");
  return JSON.stringify(settings[field]) === JSON.stringify(values)
    ? settings
    : { ...settings, [field]: values };
}
