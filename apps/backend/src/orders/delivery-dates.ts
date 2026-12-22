import { validCalendarDate } from "@lodya/core";
import { OrderInputError } from "./input.js";

const weekdays = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const months = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

export function purchaseCalendar(timeZone = "America/New_York") {
  try {
    return new Intl.DateTimeFormat("en-US", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
  } catch {
    throw new OrderInputError("Invalid LODYA_TIME_ZONE");
  }
}

export function purchaseDate(createdOn: string, calendar: Intl.DateTimeFormat): string {
  const parts = Object.fromEntries(
    calendar.formatToParts(new Date(createdOn)).map((p) => [p.type, p.value]),
  );
  return `${parts.year}-${parts.month}-${parts.day}`;
}

function dateText(year: string, month: string, day: string): string {
  return `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
}

function parseOption(value: string, purchased: string): string | null {
  if (validCalendarDate(value)) return value;
  const numeric = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(value);
  if (numeric) {
    const [, month = "", day = "", year = ""] = numeric;
    return dateText(year, month, day);
  }
  const named = /^(?:([A-Za-z]+),? )?([A-Za-z]+) (\d{1,2})(?:, (\d{4}))?$/.exec(value);
  if (!named) return null;
  const [, weekday, name, day = "", year] = named;
  const month = months.findIndex((m) => m === name || m.slice(0, 3) === name) + 1;
  if (!month) return null;
  if (year) {
    const candidate = dateText(year, String(month), day);
    return !weekday || weekdays[new Date(candidate).getUTCDay()] === weekday ? candidate : null;
  }
  // Older options omitted the year. Require a weekday match and a non-past date.
  if (!weekday) return null;
  const rollover = purchased.slice(5, 7) === "12" && month === 1;
  const deliveryYear = Number(purchased.slice(0, 4)) + (rollover ? 1 : 0);
  const candidate = dateText(String(deliveryYear), String(month), day);
  return candidate >= purchased && weekdays[new Date(candidate).getUTCDay()] === weekday
    ? candidate
    : null;
}

export function tastingDate(value: string, purchased: string): { date: string; warning?: string } {
  // One historical checkout option carried a five-digit year. Never repair arbitrary years.
  if (
    value === "Saturday November 9, 20204" &&
    purchased >= "2024-10-31" &&
    purchased <= "2024-11-09"
  ) {
    return { date: "2024-11-09", warning: "corrected historical option to 2024-11-09" };
  }
  const candidate = parseOption(value, purchased);
  if (!candidate || !validCalendarDate(candidate))
    throw new OrderInputError("freeTastingDeliveryDate");
  return { date: candidate };
}

export function nextWeek(purchased: string, weekday: string): string | null {
  if (weekday === "N/A - This is a Postpartum Meal order") return null;
  // Like the Workbook, preserve dated choices as text. Only bare weekdays imply next week.
  // Use a leap year to check the month and day without assigning a delivery year.
  const dated = /^([A-Za-z]+) (\d{1,2})\/(\d{1,2})$/.exec(weekday);
  if (
    dated &&
    weekdays.includes(dated[1] ?? "") &&
    validCalendarDate(dateText("2000", dated[2] ?? "", dated[3] ?? ""))
  )
    return null;
  const index = weekdays.indexOf(weekday);
  if (index === -1) throw new OrderInputError("deliveryDayNextWeek");
  const date = new Date(purchased);
  const monday = (8 - date.getUTCDay()) % 7 || 7;
  date.setUTCDate(date.getUTCDate() + monday + ((index + 6) % 7));
  return date.toISOString().slice(0, 10);
}
