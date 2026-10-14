import type { EditableSettings } from "@lodya/core";
export function changeSettingsCell(
  settings: EditableSettings,
  field: string,
  value: string,
): EditableSettings {
  if (field === "planningDateFrom" || field === "planningDateTo")
    return settings[field] === value ? settings : { ...settings, [field]: value };
  if (field !== "freeTastingSkus" && field !== "oneDayTastingSkus" && field !== "healthyMealSkus")
    return settings;
  const values = value === "" ? [] : value.replaceAll("\r", "").split("\n");
  return JSON.stringify(settings[field]) === JSON.stringify(values)
    ? settings
    : { ...settings, [field]: values };
}
