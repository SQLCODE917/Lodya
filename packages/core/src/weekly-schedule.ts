import { validCalendarDate } from "./calendar-date.js";
import type { DemandRange } from "./service-scheduling.js";

export type ScheduleDay = Readonly<{ date: string; mealPlanDay: number | null; skipped: boolean }>;

export function validServiceDate(date: string) {
  return !date.startsWith("0000") && validCalendarDate(date);
}

function weekday(date: string) {
  return new Date(date).getUTCDay();
}

export function calendarOffset(date: string, days: number) {
  const value = new Date(date);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

export function serviceWeek(date: string, weeks = 0): DemandRange {
  const from = calendarOffset(date, 7 * weeks - ((weekday(date) + 6) % 7));
  return { from, through: calendarOffset(from, 7) };
}

export function editDelivery(
  days: readonly ScheduleDay[],
  date: string,
  mealPlanDay: number | null,
  limit: number,
): readonly ScheduleDay[] | { reason: string } {
  if (!validServiceDate(date) || weekday(date) === 0)
    return { reason: "Choose Monday through Saturday." };
  if (
    mealPlanDay !== null &&
    (!Number.isSafeInteger(mealPlanDay) || mealPlanDay < 1 || mealPlanDay > limit)
  )
    return { reason: `Enter a meal day from 1 to ${limit}.` };
  const current = days.find((d) => d.date === date);
  if (current && current.mealPlanDay === mealPlanDay) return days;
  if (mealPlanDay === null) {
    if (!current) return { reason: "Choose a scheduled delivery to skip." };
    let carry = current.mealPlanDay;
    let last = date;
    const shifted = days.map((day) => {
      if (day.date === date) return { date, mealPlanDay: null, skipped: true };
      if (day.date < date || day.mealPlanDay === null) return day;
      const next = { ...day, mealPlanDay: carry };
      carry = day.mealPlanDay;
      last = day.date;
      return next;
    });
    let next = calendarOffset(last, 1);
    while (weekday(next) === 0 || days.some((d) => d.date === next && d.skipped))
      next = calendarOffset(next, 1);
    if (!validServiceDate(next)) return { reason: "No later service date is available." };
    return [
      ...shifted.filter((d) => d.date !== next),
      { date: next, mealPlanDay: carry, skipped: false },
    ].sort(byDate);
  }
  if (
    days.some(
      (d) =>
        d.mealPlanDay !== null &&
        ((d.date < date && d.mealPlanDay >= mealPlanDay) ||
          (d.date > date && d.mealPlanDay <= mealPlanDay)),
    )
  )
    return { reason: "Meal days must increase in date order." };
  return [...days.filter((d) => d.date !== date), { date, mealPlanDay, skipped: false }].sort(
    byDate,
  );
}
function byDate(a: ScheduleDay, b: ScheduleDay) {
  return a.date.localeCompare(b.date);
}
