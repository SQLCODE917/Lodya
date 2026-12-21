import {
  validServiceDate,
  type DemandRange,
  type SaveServiceSchedule,
  type ServiceSchedule,
} from "./service-scheduling.js";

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
  schedule: ServiceSchedule,
  date: string,
  day: number | null,
): SaveServiceSchedule | { reason: string } {
  const { revision, deliveryAllowance, skippedDates, ...identity } = schedule;
  if (!validServiceDate(date) || weekday(date) === 0)
    return { reason: "Choose Monday through Saturday." };
  if (deliveryAllowance === null) return { reason: "Confirm the delivery allowance first." };
  const skips = new Set(skippedDates);
  let start = schedule.firstServiceDate;
  function adjacent(date: string, direction: 1 | -1) {
    let next = calendarOffset(date, direction);
    while (weekday(next) === 0 || skips.has(next)) next = calendarOffset(next, direction);
    return next;
  }
  if (day === null) {
    if (date === start) start = adjacent(start, 1);
    else if (date > start) skips.add(date);
  } else {
    if (!Number.isSafeInteger(day) || day < 1 || day > deliveryAllowance)
      return { reason: `Enter a meal day from 1 to ${deliveryAllowance}.` };
    skips.delete(date);
    start = date;
    for (let prior = 1; prior < day; prior++) start = adjacent(start, -1);
  }
  return {
    ...identity,
    firstServiceDate: start,
    deliveryAllowance,
    skippedDates: [...skips].filter((skip) => skip > start).sort(),
    expectedRevision: revision,
    allocationConfirmed: true,
  };
}
